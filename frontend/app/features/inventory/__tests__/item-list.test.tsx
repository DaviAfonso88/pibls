import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { expectNoA11yViolations } from "../../../../test/axe";
import { mockAdminDefaults, mockMe, renderAdmin, userFixture } from "../../../../test/admin";
import { resetQueryCache, useSnapshots } from "../../../../test/fixtures";
import { server } from "../../../../test/server";
import { itemFixture, listEnvelope } from "./fixtures";

/* A lista do almoxarifado (spec 002, US1; contracts/admin-screens.md §1). */

const NBSP = String.fromCharCode(0x00a0);

const ITEMS = [
  itemFixture({
    id: 2,
    name: "Cadeira plástica",
    category: "MOBILIARIO",
    kind: "PATRIMONIO",
    unit: "UNIDADE",
    quantity: 1,
    location: null,
    is_active: false,
  }),
  itemFixture({ id: 1 }),
];

beforeEach(() => {
  resetQueryCache();
  window.localStorage.clear();
  useSnapshots();
  mockAdminDefaults();
  mockMe(userFixture("ALMOXARIFADO"));
});

/** Registra os endereços pedidos e responde com a lista dada. */
function mockList(items = ITEMS, meta: Parameters<typeof listEnvelope>[1] = {}) {
  const requests: URLSearchParams[] = [];
  server.use(
    http.get("*/api/admin/inventory/items", ({ request }) => {
      requests.push(new URL(request.url).searchParams);
      return HttpResponse.json(listEnvelope(items, meta));
    }),
  );
  return requests;
}

async function open(path = "/admin/almoxarifado") {
  const view = renderAdmin(path);
  await screen.findByRole("heading", { level: 1, name: "Almoxarifado" });
  return view;
}

describe("/admin/almoxarifado", () => {
  it("mostra os itens com categoria, quantidade com a unidade, local e situação, e é acessível", async () => {
    mockList();
    const { container } = await open();

    const table = await screen.findByRole("table", { name: "Itens do almoxarifado" });
    const [, chair, cup] = within(table).getAllByRole("row");
    expect(chair?.textContent).toBe(`Cadeira plásticaMobiliário1${NBSP}unidade—Inativo`);
    expect(cup?.textContent).toBe(
      `Copo plástico 200 mlDescartáveis30${NBSP}pacotesDespensa da cozinhaAtivo`,
    );
    expect(within(table).getByRole("link", { name: "Cadeira plástica" })).toHaveAttribute(
      "href",
      "/admin/almoxarifado/2",
    );
    // Abaixo de `md` os mesmos itens viram cartões
    expect(
      within(screen.getByRole("list", { name: "Itens do almoxarifado" })).getAllByRole("listitem"),
    ).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Novo item" })).toHaveAttribute(
      "href",
      "/admin/almoxarifado/novo",
    );

    await expectNoA11yViolations(container);
  });

  it("quem só consulta não vê o botão de novo item", async () => {
    mockMe(userFixture("PASTORAL", { permissions: ["estoque.read"] }));
    mockList();
    await open();

    await screen.findByRole("table");
    expect(screen.queryByRole("link", { name: "Novo item" })).toBeNull();
  });

  it("sem permissão do estoque mostra a tela de sem acesso e não pede a lista", async () => {
    mockMe(userFixture("PASTORAL"));
    const requests = mockList();
    renderAdmin("/admin/almoxarifado");

    expect(
      await screen.findByRole("heading", { name: "Você não tem acesso a esta área" }),
    ).toBeVisible();
    expect(requests).toHaveLength(0);
  });

  it("lê os filtros do endereço, em pt-BR, e os manda para a API", async () => {
    const requests = mockList();
    await open(
      "/admin/almoxarifado?busca=copo&categoria=DESCARTAVEIS&tipo=CONSUMO&local=Sal%C3%A3o+social&situacao=inativos&pagina=2",
    );
    await screen.findByRole("table");

    expect(Object.fromEntries(requests.at(-1) ?? [])).toEqual({
      q: "copo",
      category: "DESCARTAVEIS",
      kind: "CONSUMO",
      location: "Salão social",
      status: "inactive",
      page: "2",
    });
    expect(screen.getByRole("searchbox", { name: "Buscar pelo nome" })).toHaveValue("copo");
    expect(screen.getByRole("combobox", { name: "Categoria" })).toHaveValue("DESCARTAVEIS");
    expect(screen.getByRole("combobox", { name: "Tipo" })).toHaveValue("CONSUMO");
    expect(screen.getByRole("combobox", { name: "Local" })).toHaveValue("Salão social");
    expect(screen.getByRole("combobox", { name: "Situação" })).toHaveValue("inativos");
  });

  it("ignora valor desconhecido no endereço", async () => {
    const requests = mockList();
    await open("/admin/almoxarifado?categoria=COMIDA&tipo=x&situacao=apagados&pagina=-1");
    await screen.findByRole("table");

    expect(Object.fromEntries(requests.at(-1) ?? [])).toEqual({});
  });

  it("escolher um filtro e digitar na busca atualizam o endereço e voltam à primeira página", async () => {
    mockList();
    const user = userEvent.setup();
    const { router } = await open("/admin/almoxarifado?pagina=2");
    await screen.findByRole("table");

    await user.selectOptions(screen.getByRole("combobox", { name: "Situação" }), "todos");
    expect(router.state.location.search).toBe("?situacao=todos");

    await user.type(screen.getByRole("searchbox", { name: "Buscar pelo nome" }), "plastico");
    await waitFor(() =>
      expect(router.state.location.search).toBe("?busca=plastico&situacao=todos"),
    );
  });

  it("apagar a busca e escolher um filtro em seguida não traz a busca antiga de volta", async () => {
    mockList();
    const user = userEvent.setup();
    const { router } = await open("/admin/almoxarifado?busca=cafe");
    await screen.findByRole("table");

    await user.clear(screen.getByRole("searchbox", { name: "Buscar pelo nome" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Categoria" }), "MOBILIARIO");

    await waitFor(() => expect(router.state.location.search).toBe("?categoria=MOBILIARIO"));
  });

  it("pagina pelo endereço", async () => {
    mockList(ITEMS, { total: 40, last_page: 2 });
    await open("/admin/almoxarifado?tipo=CONSUMO");

    expect(await screen.findByRole("link", { name: "Página 2" })).toHaveAttribute(
      "href",
      "/admin/almoxarifado?tipo=CONSUMO&pagina=2",
    );
  });

  it("vazio sem filtro convida a cadastrar o primeiro item", async () => {
    mockList([]);
    await open();

    expect(await screen.findByText("Nenhum item cadastrado ainda.")).toBeVisible();
    expect(screen.getByRole("link", { name: "Cadastrar o primeiro item" })).toHaveAttribute(
      "href",
      "/admin/almoxarifado/novo",
    );
  });

  it("vazio com filtro oferece limpar os filtros", async () => {
    mockList([]);
    const user = userEvent.setup();
    const { router } = await open("/admin/almoxarifado?busca=sofa");

    expect(await screen.findByText("Nenhum item encontrado com esses filtros.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Limpar filtros" }));

    expect(router.state.location.search).toBe("");
    expect(screen.getByRole("searchbox", { name: "Buscar pelo nome" })).toHaveValue("");
  });

  it("mostra o erro com 'Tentar novamente'", async () => {
    let calls = 0;
    server.use(
      http.get("*/api/admin/inventory/items", () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              {
                error: {
                  code: "INTERNAL_ERROR",
                  message: "Algo deu errado.",
                  details: [],
                  traceId: "t",
                },
              },
              { status: 500 },
            )
          : HttpResponse.json(listEnvelope(ITEMS));
      }),
    );
    const user = userEvent.setup();
    await open();

    expect(await screen.findByText("Não foi possível carregar o almoxarifado.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Tentar novamente" }));

    expect(await screen.findByRole("table")).toBeVisible();
  });
});

/** O que `saveBlob` faz no navegador: o link temporário clicado, com o nome do arquivo. */
function captureDownloads(): string[] {
  const names: string[] = [];
  URL.createObjectURL = vi.fn(() => "blob:teste");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    names.push(this.download);
  });
  return names;
}

describe("exportar a lista e ver as movimentações", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ["quem gerencia", ["estoque.read", "estoque.write"]],
    ["quem só consulta", ["estoque.read"]],
  ])("%s baixa a planilha com os filtros da tela, sem a página", async (_, permissions) => {
    mockMe(userFixture("ALMOXARIFADO", { permissions }));
    mockList();
    const downloads = captureDownloads();
    const asked: URLSearchParams[] = [];
    server.use(
      http.get("*/api/admin/inventory/items/export.csv", ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return new HttpResponse("Nome\r\n", {
          headers: {
            "Content-Type": "text/csv; charset=UTF-8",
            "Content-Disposition": 'attachment; filename="almoxarifado-20261130.csv"',
          },
        });
      }),
    );
    const user = userEvent.setup();
    await open(
      "/admin/almoxarifado?busca=copo&categoria=DESCARTAVEIS&situacao=todos&abaixo_do_minimo=1&pagina=2",
    );

    await user.click(screen.getByRole("button", { name: "Exportar lista" }));

    expect(await screen.findByText("Planilha exportada.")).toBeInTheDocument();
    expect(downloads).toEqual(["almoxarifado-20261130.csv"]);
    expect(Object.fromEntries(asked.at(-1) ?? [])).toEqual({
      q: "copo",
      category: "DESCARTAVEIS",
      status: "all",
      below_minimum: "1",
    });
  });

  it("mostra a recusa do servidor quando o limite de exportações estoura", async () => {
    mockList();
    const downloads = captureDownloads();
    const message = "Muitas tentativas. Aguarde alguns minutos e tente de novo.";
    server.use(
      http.get("*/api/admin/inventory/items/export.csv", () =>
        HttpResponse.json(
          { error: { code: "TOO_MANY_REQUESTS", message, details: [], traceId: "t-429" } },
          { status: 429 },
        ),
      ),
    );
    const user = userEvent.setup();
    await open();

    await user.click(screen.getByRole("button", { name: "Exportar lista" }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(downloads).toEqual([]);
  });

  it("leva às movimentações", async () => {
    mockList();
    await open();

    expect(screen.getByRole("link", { name: "Movimentações" })).toHaveAttribute(
      "href",
      "/admin/almoxarifado/movimentacoes",
    );
  });
});
