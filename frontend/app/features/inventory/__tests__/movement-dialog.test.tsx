import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { expectNoA11yViolations } from "../../../../test/axe";
import { mockAdminDefaults, mockMe, renderAdmin, userFixture } from "../../../../test/admin";
import { resetQueryCache, useSnapshots } from "../../../../test/fixtures";
import { server } from "../../../../test/server";
import { historyEnvelope, itemFixture, listEnvelope, type ItemFixture } from "./fixtures";

/* O diálogo de entrada, saída e ajuste (spec 002, US2; contracts/admin-screens.md §4). */

const NBSP = String.fromCharCode(0x00a0);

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
    http.get("*/api/admin/inventory/items/:id", () => HttpResponse.json({ data: stored })),
  );
});

interface Movement {
  type: string;
  quantity?: number;
  counted_quantity?: number;
  note: string | null;
}

/** Registra os envios e devolve o item com o saldo novo, como a API. */
function captureMovements() {
  const sent: Movement[] = [];
  server.use(
    http.post("*/api/admin/inventory/items/:id/movements", async ({ request }) => {
      const body = (await request.json()) as Movement;
      sent.push(body);
      const before = stored.quantity;
      const amount = body.quantity ?? 0;
      const after =
        body.type === "AJUSTE"
          ? (body.counted_quantity ?? 0)
          : before + (body.type === "ENTRADA" ? amount : -amount);
      stored = { ...stored, quantity: after };

      return HttpResponse.json(
        {
          data: {
            entry: {
              id: 100 + sent.length,
              kind: body.type,
              quantity_delta: after - before,
              balance_before: before,
              balance_after: after,
              note: body.note,
              changes: null,
              actor: stored.created_by,
              created_at: "2026-11-30T12:00:00Z",
            },
            item: stored,
          },
        },
        { status: 201 },
      );
    }),
  );
  return sent;
}

/** A API recusa; `change` imita o que outra pessoa fez no item enquanto o diálogo estava aberto. */
function refuseMovement(code: string, message: string, change: Partial<ItemFixture> = {}) {
  server.use(
    http.post("*/api/admin/inventory/items/:id/movements", () => {
      stored = { ...stored, ...change };
      return HttpResponse.json(
        { error: { code, message, details: [], traceId: "t" } },
        { status: 409 },
      );
    }),
  );
}

async function openDetail() {
  const view = renderAdmin("/admin/almoxarifado/1");
  await screen.findByRole("heading", { level: 1, name: "Copo plástico 200 ml" });
  return view;
}

async function openDialog(button: string, title: string) {
  const user = userEvent.setup();
  const view = await openDetail();
  const origin = screen.getByRole("button", { name: button });
  await user.click(origin);
  const dialog = await screen.findByRole("dialog", { name: title });
  return { ...view, user, origin, dialog };
}

const submit = (dialog: HTMLElement) => within(dialog).getByRole("button", { name: "Registrar" });

describe("entrada", () => {
  it("envia a quantidade, avisa com o saldo novo, fecha e atualiza o item", async () => {
    const sent = captureMovements();
    const { user, dialog, origin } = await openDialog("Entrada", "Registrar entrada");
    expect(
      within(dialog).getByText(`Saldo atual: 30${NBSP}pacotes`, { normalizer: (s) => s }),
    ).toBeVisible();

    const quantity = within(dialog).getByLabelText("Quantidade");
    await waitFor(() => expect(quantity).toHaveFocus());
    await expectNoA11yViolations(dialog);

    await user.type(quantity, "5");
    await user.type(within(dialog).getByLabelText(/Observação/), "  Compra na papelaria ");
    await user.click(submit(dialog));

    expect(
      await screen.findByText(`Entrada registrada. Saldo: 35${NBSP}pacotes.`, {
        normalizer: (s) => s,
      }),
    ).toBeVisible();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(origin).toHaveFocus());
    expect(sent).toEqual([{ type: "ENTRADA", quantity: 5, note: "Compra na papelaria" }]);
    expect(screen.getByText(`35${NBSP}pacotes`, { normalizer: (s) => s })).toBeVisible();
  });

  it.each(["", "0", "-1", "1,5", "muito"])("recusa a quantidade “%s” sem enviar", async (value) => {
    const sent = captureMovements();
    const { user, dialog } = await openDialog("Entrada", "Registrar entrada");

    if (value !== "") await user.type(within(dialog).getByLabelText("Quantidade"), value);
    await user.click(submit(dialog));

    expect(
      await within(dialog).findByText("Informe uma quantidade inteira maior que zero."),
    ).toBeVisible();
    expect(within(dialog).getByLabelText("Quantidade")).toHaveFocus();
    expect(sent).toHaveLength(0);
  });

  it("recusa a entrada que passaria de 999.999", async () => {
    const sent = captureMovements();
    const { user, dialog } = await openDialog("Entrada", "Registrar entrada");

    await user.type(within(dialog).getByLabelText("Quantidade"), "999999");
    await user.click(submit(dialog));

    expect(await within(dialog).findByText("O saldo não pode passar de 999.999.")).toBeVisible();
    expect(sent).toHaveLength(0);
  });

  it("começa vazio a cada abertura e fecha com Cancelar sem enviar", async () => {
    const sent = captureMovements();
    const { user, dialog, origin } = await openDialog("Entrada", "Registrar entrada");

    await user.type(within(dialog).getByLabelText("Quantidade"), "8");
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(origin).toHaveFocus());

    await user.click(origin);
    const again = await screen.findByRole("dialog", { name: "Registrar entrada" });

    expect(within(again).getByLabelText("Quantidade")).toHaveValue("");
    expect(sent).toHaveLength(0);
  });
});

describe("saída", () => {
  it("mostra o saldo depois enquanto digita e envia sem observação", async () => {
    const sent = captureMovements();
    const { user, dialog } = await openDialog("Saída", "Registrar saída");

    await user.type(within(dialog).getByLabelText("Quantidade"), "5");
    expect(within(dialog).getByRole("status")).toHaveTextContent("Saldo depois: 25 pacotes");

    await user.click(submit(dialog));

    expect(
      await screen.findByText(`Saída registrada. Saldo: 25${NBSP}pacotes.`, {
        normalizer: (s) => s,
      }),
    ).toBeVisible();
    expect(sent).toEqual([{ type: "SAIDA", quantity: 5, note: null }]);
  });

  it("BR-093 recusa na tela a saída acima do saldo", async () => {
    const sent = captureMovements();
    const { user, dialog } = await openDialog("Saída", "Registrar saída");

    await user.type(within(dialog).getByLabelText("Quantidade"), "100");
    expect(within(dialog).getByRole("status")).toBeEmptyDOMElement();
    await user.click(submit(dialog));

    expect(await within(dialog).findByText("Saldo insuficiente: há 30 em estoque.")).toBeVisible();
    expect(sent).toHaveLength(0);
  });

  it("mostra a recusa do servidor dentro do diálogo e recarrega o saldo", async () => {
    refuseMovement("INSUFFICIENT_STOCK", "Saldo insuficiente: há 2 em estoque.", { quantity: 2 });
    const { user, dialog } = await openDialog("Saída", "Registrar saída");

    await user.type(within(dialog).getByLabelText("Quantidade"), "5");
    await user.click(submit(dialog));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Saldo insuficiente: há 2 em estoque.",
    );
    expect(await within(dialog).findByText(/Saldo atual: 2\spacotes/)).toBeVisible();
    expect(within(dialog).getByLabelText("Quantidade")).toHaveValue("5");
  });

  it("BR-095 mostra a recusa de item desativado por outra pessoa e trava os botões", async () => {
    refuseMovement("ITEM_INACTIVE", "Este item está inativo. Reative-o para movimentar.", {
      is_active: false,
      quantity: 0,
    });
    const { user, dialog } = await openDialog("Saída", "Registrar saída");

    await user.type(within(dialog).getByLabelText("Quantidade"), "1");
    await user.click(submit(dialog));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Este item está inativo. Reative-o para movimentar.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Saída" })).toBeDisabled();
  });
});

describe("ajuste de contagem", () => {
  it("mostra a diferença, exige o motivo e envia a quantidade contada", async () => {
    const sent = captureMovements();
    const { user, dialog } = await openDialog("Ajuste de contagem", "Ajuste de contagem");
    const counted = within(dialog).getByLabelText("Quantidade contada");

    await user.type(counted, "27");
    expect(within(dialog).getByRole("status")).toHaveTextContent("−3 em relação ao saldo");
    await user.clear(counted);
    await user.type(counted, "33");
    expect(within(dialog).getByRole("status")).toHaveTextContent("+3 em relação ao saldo");

    await user.click(submit(dialog));
    expect(await within(dialog).findByText("Explique o motivo do ajuste.")).toBeVisible();
    expect(sent).toHaveLength(0);

    const note = within(dialog).getByLabelText("Observação");
    expect(note).toBeRequired();
    await user.type(note, "Inventário");
    await user.click(submit(dialog));

    expect(
      await screen.findByText(`Ajuste registrado. Saldo: 33${NBSP}pacotes.`, {
        normalizer: (s) => s,
      }),
    ).toBeVisible();
    expect(sent).toEqual([{ type: "AJUSTE", counted_quantity: 33, note: "Inventário" }]);
  });

  it("BR-092 recusa a contagem igual ao saldo", async () => {
    const sent = captureMovements();
    const { user, dialog } = await openDialog("Ajuste de contagem", "Ajuste de contagem");

    await user.type(within(dialog).getByLabelText("Quantidade contada"), "30");
    await user.type(within(dialog).getByLabelText("Observação"), "Inventário");
    await user.click(submit(dialog));

    expect(
      await within(dialog).findByText(
        "A quantidade contada é igual ao saldo atual. Não há o que ajustar.",
      ),
    ).toBeVisible();
    expect(sent).toHaveLength(0);
  });

  it("põe o erro de validação do servidor no campo", async () => {
    server.use(
      http.post("*/api/admin/inventory/items/:id/movements", () =>
        HttpResponse.json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "Confira os campos destacados.",
              details: [
                {
                  field: "counted_quantity",
                  code: "max",
                  message: "A quantidade contada é grande demais.",
                },
              ],
              traceId: "t",
            },
          },
          { status: 422 },
        ),
      ),
    );
    const { user, dialog } = await openDialog("Ajuste de contagem", "Ajuste de contagem");

    await user.type(within(dialog).getByLabelText("Quantidade contada"), "1");
    await user.type(within(dialog).getByLabelText("Observação"), "Inventário");
    await user.click(submit(dialog));

    expect(await within(dialog).findByText("A quantidade contada é grande demais.")).toBeVisible();
  });
});

describe("item inativo e quem só consulta", () => {
  it("BR-095 desativa os três botões e explica o motivo", async () => {
    stored = itemFixture({ is_active: false, quantity: 0 });
    await openDetail();

    for (const name of ["Entrada", "Saída", "Ajuste de contagem"]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
      expect(screen.getByRole("button", { name })).toHaveAccessibleDescription(
        "Reative o item para movimentar.",
      );
    }
  });

  it("não oferece movimentação a quem não pode alterar", async () => {
    mockMe(userFixture("ALMOXARIFADO", { permissions: ["estoque.read"] }));
    await openDetail();

    expect(screen.queryByRole("button", { name: "Entrada" })).not.toBeInTheDocument();
  });
});
