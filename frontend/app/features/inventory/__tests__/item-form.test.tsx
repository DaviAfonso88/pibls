import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { expectNoA11yViolations } from "../../../../test/axe";
import { mockAdminDefaults, mockMe, renderAdmin, userFixture } from "../../../../test/admin";
import { resetQueryCache, useSnapshots } from "../../../../test/fixtures";
import { server } from "../../../../test/server";
import { historyEnvelope, itemFixture, listEnvelope, type ItemFixture } from "./fixtures";

/* O formulário do item e o detalhe (spec 002, US1; contracts/admin-screens.md §2 e §3). */

const NBSP = String.fromCharCode(0x00a0);
const CONFLICT =
  "Este item foi alterado por outra pessoa enquanto você editava. Recarregue para ver a versão atual.";

const apiError = (code: string, message: string, status: number, details: object[] = []) =>
  HttpResponse.json({ error: { code, message, details, traceId: "t" } }, { status });

let stored: ItemFixture;

beforeEach(() => {
  resetQueryCache();
  window.localStorage.clear();
  useSnapshots();
  mockAdminDefaults();
  mockMe(userFixture("ALMOXARIFADO"));
  stored = itemFixture();
  server.use(
    http.get("*/sanctum/csrf-cookie", () => new HttpResponse(null, { status: 204 })),
    http.get("*/api/admin/inventory/items", () => HttpResponse.json(listEnvelope([stored]))),
    http.get("*/api/admin/inventory/items/:id/history", () =>
      HttpResponse.json(historyEnvelope([])),
    ),
    http.get("*/api/admin/inventory/items/:id", ({ params }) =>
      Number(params.id) === stored.id
        ? HttpResponse.json({ data: stored })
        : apiError("NOT_FOUND", "Não encontramos.", 404),
    ),
  );
});

/** Registra os corpos das escritas e responde com o item do teste. */
function captureWrite(method: "post" | "patch", path: string) {
  const sent: Record<string, unknown>[] = [];
  server.use(
    http[method](path, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      sent.push(body);
      stored = { ...stored, ...(body as Partial<ItemFixture>), version: stored.version + 1 };
      return HttpResponse.json({ data: stored }, { status: method === "post" ? 201 : 200 });
    }),
  );
  return sent;
}

const field = (name: string | RegExp) => screen.getByLabelText(name);

async function openNew() {
  const view = renderAdmin("/admin/almoxarifado/novo");
  await screen.findByRole("heading", { level: 1, name: "Novo item" });
  return view;
}

async function openEdit() {
  const view = renderAdmin("/admin/almoxarifado/1/editar");
  await screen.findByRole("heading", { level: 1, name: "Editar Copo plástico 200 ml" });
  return view;
}

async function fillRequired(user: ReturnType<typeof userEvent.setup>) {
  await user.type(field("Nome"), "  Papel   A4 ");
  await user.selectOptions(field("Categoria"), "ESCRITORIO");
  await user.click(screen.getByRole("radio", { name: "Material de consumo" }));
  await user.selectOptions(field("Unidade"), "RESMA");
  await user.type(field("Quantidade inicial"), "12");
}

describe("/admin/almoxarifado/novo", () => {
  it("cadastra com os campos limpos, avisa e vai para o item", async () => {
    const sent = captureWrite("post", "*/api/admin/inventory/items");
    const user = userEvent.setup();
    const { router, container } = await openNew();
    await expectNoA11yViolations(container);

    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/admin/almoxarifado/1"));
    expect(sent).toEqual([
      {
        name: "Papel A4",
        category: "ESCRITORIO",
        kind: "CONSUMO",
        unit: "RESMA",
        location: null,
        minimum_quantity: null,
        conservation_state: null,
        notes: null,
        initial_quantity: 12,
      },
    ]);
    expect(await screen.findByText("Item cadastrado.")).toBeVisible();
  });

  it("pede os campos obrigatórios antes de enviar", async () => {
    const sent = captureWrite("post", "*/api/admin/inventory/items");
    const user = userEvent.setup();
    await openNew();

    await user.click(screen.getByRole("button", { name: "Salvar" }));

    expect(await screen.findByText("O nome precisa ter de 2 a 120 caracteres.")).toBeVisible();
    expect(screen.getByText("Informe um número inteiro de 0 a 999.999.")).toBeVisible();
    expect(screen.getAllByText("Este campo é obrigatório.")).toHaveLength(3);
    // O foco vai ao primeiro erro na ordem da tela
    expect(field("Nome")).toHaveFocus();
    expect(sent).toHaveLength(0);
  });

  it("com o nome preenchido, o foco vai ao próximo campo com erro", async () => {
    const user = userEvent.setup();
    await openNew();
    await user.type(field("Nome"), "Balde");

    await user.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(field("Categoria")).toHaveFocus());
  });

  it.each(["-1", "1.5", "1000000"])("recusa a quantidade %s", async (value) => {
    const sent = captureWrite("post", "*/api/admin/inventory/items");
    const user = userEvent.setup();
    await openNew();
    await fillRequired(user);
    await user.clear(field("Quantidade inicial"));
    await user.type(field("Quantidade inicial"), value);

    await user.click(screen.getByRole("button", { name: "Salvar" }));

    expect(await screen.findByText("Informe um número inteiro de 0 a 999.999.")).toBeVisible();
    expect(sent).toHaveLength(0);
  });

  it("BR-100 só mostra o estado de conservação para patrimônio", async () => {
    const sent = captureWrite("post", "*/api/admin/inventory/items");
    const user = userEvent.setup();
    await openNew();
    await fillRequired(user);
    expect(screen.queryByLabelText(/Estado de conservação/)).toBeNull();

    await user.click(screen.getByRole("radio", { name: "Patrimônio" }));
    await user.selectOptions(field(/Estado de conservação/), "BOM");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ kind: "PATRIMONIO", conservation_state: "BOM" });
  });

  it("BR-090 mostra o nome repetido no campo Nome", async () => {
    server.use(
      http.post("*/api/admin/inventory/items", () =>
        apiError("DUPLICATE_ITEM_NAME", "Já existe um item com este nome.", 409),
      ),
    );
    const user = userEvent.setup();
    await openNew();
    await fillRequired(user);

    await user.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() =>
      expect(field("Nome")).toHaveAccessibleDescription("Já existe um item com este nome."),
    );
    expect(field("Nome")).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByRole("link", { name: "Ver item inativo" })).toBeNull();
  });

  it("BR-090 com item inativo, oferece o caminho até ele", async () => {
    const message = "Já existe um item inativo com este nome. Reative-o em vez de cadastrar outro.";
    server.use(
      http.post("*/api/admin/inventory/items", () =>
        apiError("DUPLICATE_ITEM_NAME", message, 409, [
          { field: "name", code: "ITEM_INACTIVE", message },
        ]),
      ),
    );
    const user = userEvent.setup();
    await openNew();
    await fillRequired(user);

    await user.click(screen.getByRole("button", { name: "Salvar" }));

    expect(await screen.findByRole("link", { name: "Ver item inativo" })).toHaveAttribute(
      "href",
      "/admin/almoxarifado?busca=Papel+A4&situacao=inativos",
    );
    expect(screen.getByText(message)).toBeVisible();
  });

  it("quem só consulta não abre o formulário", async () => {
    mockMe(userFixture("PASTORAL", { permissions: ["estoque.read"] }));
    renderAdmin("/admin/almoxarifado/novo");

    expect(
      await screen.findByRole("heading", { name: "Você não tem acesso a esta área" }),
    ).toBeVisible();
  });
});

describe("/admin/almoxarifado/:id/editar", () => {
  it("não tem campo de quantidade, manda a versão e avisa", async () => {
    const sent = captureWrite("patch", "*/api/admin/inventory/items/:id");
    const user = userEvent.setup();
    const { router } = await openEdit();

    expect(screen.queryByLabelText("Quantidade inicial")).toBeNull();
    expect(
      screen.getByText(`Quantidade atual: 30${NBSP}pacotes`, { normalizer: (t) => t }),
    ).toBeVisible();
    await user.clear(field(/^Local/));
    await user.type(field(/^Local/), "Salão social");
    await user.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/admin/almoxarifado/1"));
    expect(sent).toEqual([
      {
        name: "Copo plástico 200 ml",
        category: "DESCARTAVEIS",
        kind: "CONSUMO",
        unit: "PACOTE",
        location: "Salão social",
        minimum_quantity: 10,
        conservation_state: null,
        notes: null,
        version: 1,
      },
    ]);
    expect(await screen.findByText("Item atualizado.")).toBeVisible();
  });

  it("avisa que trocar a unidade não converte a quantidade", async () => {
    const user = userEvent.setup();
    await openEdit();
    const warning = "A quantidade não é convertida. Se precisar, registre um ajuste de contagem.";
    expect(screen.queryByText(warning)).toBeNull();

    await user.selectOptions(field("Unidade"), "CAIXA");

    expect(screen.getByText(warning)).toBeVisible();
  });

  it("BR-097 no conflito, mantém o digitado até a pessoa confirmar que quer recarregar", async () => {
    server.use(
      http.patch("*/api/admin/inventory/items/:id", () => apiError("EDIT_CONFLICT", CONFLICT, 409)),
    );
    const user = userEvent.setup();
    await openEdit();
    await user.clear(field(/^Local/));
    await user.type(field(/^Local/), "Minha mudança");

    await user.click(screen.getByRole("button", { name: "Salvar" }));

    expect(await screen.findByText(CONFLICT)).toBeVisible();
    expect(field(/^Local/)).toHaveValue("Minha mudança");

    stored = { ...stored, location: "Mudança da outra pessoa", version: 2 };
    await user.click(screen.getByRole("button", { name: "Recarregar" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Recarregar o item?" });
    await user.click(within(dialog).getByRole("button", { name: "Recarregar" }));

    await waitFor(() => expect(field(/^Local/)).toHaveValue("Mudança da outra pessoa"));
    expect(screen.queryByText(CONFLICT)).toBeNull();

    const sent = captureWrite("patch", "*/api/admin/inventory/items/:id");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(sent[0]).toMatchObject({ version: 2 }));
  });

  it("item que não existe mostra 'Item não encontrado'", async () => {
    renderAdmin("/admin/almoxarifado/999/editar");

    expect(await screen.findByRole("heading", { name: "Item não encontrado" })).toBeVisible();
  });
});

describe("/admin/almoxarifado/:id", () => {
  async function openDetail() {
    const view = renderAdmin("/admin/almoxarifado/1");
    await screen.findByRole("heading", { level: 1, name: "Copo plástico 200 ml" });
    return view;
  }

  it("mostra a quantidade, os selos e os dados, com as ações de quem gerencia, e é acessível", async () => {
    const { container } = await openDetail();

    expect(screen.getByText(`30${NBSP}pacotes`, { normalizer: (t) => t })).toBeVisible();
    expect(screen.getByText("Descartáveis")).toBeVisible();
    expect(screen.getByText("Material de consumo")).toBeVisible();
    expect(screen.getByText("Despensa da cozinha")).toBeVisible();
    expect(screen.queryByText("Estado de conservação")).toBeNull();
    expect(screen.getByRole("link", { name: "Editar" })).toHaveAttribute(
      "href",
      "/admin/almoxarifado/1/editar",
    );
    expect(screen.getByRole("button", { name: "Desativar" })).toBeEnabled();

    await expectNoA11yViolations(container);
  });

  it("quem só consulta não vê as ações", async () => {
    mockMe(userFixture("PASTORAL", { permissions: ["estoque.read"] }));
    await openDetail();

    expect(screen.queryByRole("link", { name: "Editar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Desativar" })).toBeNull();
  });

  it("BR-096 mostra a recusa de desativar com saldo dentro da confirmação", async () => {
    const message = "Zere o saldo com uma saída ou um ajuste antes de desativar o item.";
    server.use(
      http.post("*/api/admin/inventory/items/:id/deactivate", () =>
        apiError("ITEM_HAS_STOCK", message, 409),
      ),
    );
    const user = userEvent.setup();
    await openDetail();

    await user.click(screen.getByRole("button", { name: "Desativar" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Desativar" }));

    expect(await within(dialog).findByText(message)).toBeVisible();
  });

  it("desativa depois da confirmação e passa a oferecer reativar", async () => {
    server.use(
      http.post("*/api/admin/inventory/items/:id/deactivate", () => {
        stored = { ...stored, quantity: 0, is_active: false };
        return HttpResponse.json({ data: stored });
      }),
      http.post("*/api/admin/inventory/items/:id/reactivate", () => {
        stored = { ...stored, is_active: true };
        return HttpResponse.json({ data: stored });
      }),
    );
    const user = userEvent.setup();
    await openDetail();

    await user.click(screen.getByRole("button", { name: "Desativar" }));
    const dialog = await screen.findByRole("alertdialog", {
      name: "Desativar Copo plástico 200 ml?",
    });
    await user.click(within(dialog).getByRole("button", { name: "Desativar" }));

    expect(await screen.findByText("Item desativado.")).toBeVisible();
    expect(screen.getByText("Inativo")).toBeVisible();
    await user.click(await screen.findByRole("button", { name: "Reativar" }));

    expect(await screen.findByText("Item reativado.")).toBeVisible();
    expect(await screen.findByRole("button", { name: "Desativar" })).toBeVisible();
  });

  it.each(["/admin/almoxarifado/999", "/admin/almoxarifado/abc"])(
    "%s mostra 'Item não encontrado' com o caminho de volta",
    async (path) => {
      renderAdmin(path);

      expect(await screen.findByRole("heading", { name: "Item não encontrado" })).toBeVisible();
      expect(screen.getByRole("link", { name: "Voltar para a lista" })).toHaveAttribute(
        "href",
        "/admin/almoxarifado",
      );
    },
  );
});
