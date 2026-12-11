import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { expectNoA11yViolations } from "../../../../test/axe";
import { mockAdminDefaults, mockMe, renderAdmin, userFixture } from "../../../../test/admin";
import { resetQueryCache, useSnapshots } from "../../../../test/fixtures";
import { server } from "../../../../test/server";
import { itemFixture, listEnvelope, movementEnvelopeList, movementFixture } from "./fixtures";

/* A lista geral de movimentações (spec 002, US6; contracts/admin-screens.md §5). */

const NBSP = String.fromCharCode(0x00a0);
const ACTORS = [
  { id: 7, name: "Alice Almoxarife", is_active: true },
  { id: 8, name: "Bruno Antigo", is_active: false },
];

let requests: URL[];
let movements: ReturnType<typeof movementFixture>[];
let lastPage: number;

beforeEach(() => {
  resetQueryCache();
  window.localStorage.clear();
  useSnapshots();
  mockAdminDefaults();
  mockMe(userFixture("ALMOXARIFADO"));
  requests = [];
  lastPage = 1;
  movements = [
    movementFixture({
      id: 12,
      kind: "SAIDA",
      quantity_delta: -5,
      balance_before: 30,
      balance_after: 25,
      note: "Culto de domingo",
      actor: ACTORS[1],
      created_at: "2026-11-11T02:30:00Z",
    }),
    movementFixture({ id: 11 }),
  ];
  server.use(
    http.get("*/api/admin/inventory/movements", ({ request }) => {
      requests.push(new URL(request.url));
      return HttpResponse.json(movementEnvelopeList(movements, ACTORS, lastPage));
    }),
    http.get("*/api/admin/inventory/items", () =>
      HttpResponse.json(
        listEnvelope([
          itemFixture({ id: 1, name: "Copo plástico 200 ml" }),
          itemFixture({ id: 3, name: "Água sanitária" }),
        ]),
      ),
    ),
    http.get("*/api/admin/inventory/items/:id", () =>
      HttpResponse.json({ data: itemFixture({ id: 3, name: "Água sanitária" }) }),
    ),
  );
});

const table = () => screen.findByRole("table", { name: "Movimentações do almoxarifado" });
const lastRequest = (name: string) => requests.at(-1)?.searchParams.get(name) ?? null;

async function open(path = "/admin/almoxarifado/movimentacoes") {
  const view = renderAdmin(path);
  await screen.findByRole("heading", { level: 1, name: "Movimentações" });
  return view;
}

describe("/admin/almoxarifado/movimentacoes", () => {
  it("mostra data, item, tipo, quantidade com sinal, saldo, observação e autor", async () => {
    const { container } = await open();

    const headers = within(await table())
      .getAllByRole("columnheader")
      .map((header) => header.textContent);
    expect(headers).toEqual([
      "Data e hora",
      "Item",
      "Tipo",
      "Quantidade",
      "Saldo depois",
      "Observação",
      "Quem registrou",
    ]);
    const row = within(await table()).getByRole("row", { name: /Culto de domingo/ });
    const cells = within(row)
      .getAllByRole("cell")
      .map((cell) => cell.textContent);
    // O tipo e o autor também estão sob o item e a observação: é onde aparecem quando a tabela é estreita
    expect(cells).toEqual([
      "10/11/2026 às 23h30",
      "Copo plástico 200 mlSaída",
      "Saída",
      `−5${NBSP}pacotes`,
      "25",
      "Culto de domingoBruno Antigo (inativo)",
      "Bruno Antigo (inativo)",
    ]);
    expect(within(row).getByRole("link", { name: "Copo plástico 200 ml" })).toHaveAttribute(
      "href",
      "/admin/almoxarifado/1",
    );
    await expectNoA11yViolations(container);
  });

  it("os filtros vão para o endereço, em pt-BR, e para a API", async () => {
    const user = userEvent.setup();
    const { router } = await open("/admin/almoxarifado/movimentacoes?pagina=2");
    await table();
    expect(lastRequest("page")).toBe("2");

    await user.selectOptions(screen.getByRole("combobox", { name: "Tipo" }), "Saída");
    await waitFor(() => expect(router.state.location.search).toBe("?tipo=SAIDA"));
    await waitFor(() => expect(lastRequest("type")).toBe("SAIDA"));

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Quem registrou" }),
      "Bruno Antigo (inativo)",
    );
    await waitFor(() => expect(lastRequest("actor_id")).toBe("8"));

    await user.type(screen.getByLabelText("De"), "2026-11-01");
    await user.type(screen.getByLabelText("Até"), "2026-11-30");
    await waitFor(() => expect(lastRequest("to")).toBe("2026-11-30"));
    expect(lastRequest("from")).toBe("2026-11-01");
    expect(router.state.location.search).toBe("?de=2026-11-01&ate=2026-11-30&tipo=SAIDA&autor=8");
    expect(lastRequest("page")).toBeNull();
  });

  it("escolhe o item pelo nome, sem diferenciar acento, e o desfaz ao limpar o campo", async () => {
    const user = userEvent.setup();
    const { router } = await open();
    const field = screen.getByRole("combobox", { name: "Item" });

    await user.type(field, "agua sanitaria");

    await waitFor(() => expect(router.state.location.search).toBe("?item=3"));
    await waitFor(() => expect(lastRequest("item_id")).toBe("3"));

    await user.clear(field);

    await waitFor(() => expect(router.state.location.search).toBe(""));
  });

  it("mostra os filtros que vieram no endereço e os limpa de uma vez", async () => {
    const user = userEvent.setup();
    movements = [];
    const { router } = await open(
      "/admin/almoxarifado/movimentacoes?de=2026-11-01&ate=2026-11-10&tipo=AJUSTE&item=3&autor=7",
    );

    expect(await screen.findByText("Nenhuma movimentação neste período.")).toBeVisible();
    expect(screen.getByLabelText("De")).toHaveValue("2026-11-01");
    expect(screen.getByLabelText("Até")).toHaveValue("2026-11-10");
    expect(screen.getByRole("combobox", { name: "Tipo" })).toHaveValue("AJUSTE");
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Item" })).toHaveValue("Água sanitária"),
    );
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Quem registrou" })).toHaveValue("7"),
    );

    await user.click(screen.getByRole("button", { name: "Limpar filtros" }));

    await waitFor(() => expect(router.state.location.search).toBe(""));
    expect(screen.getByLabelText("De")).toHaveValue("");
    expect(screen.getByRole("combobox", { name: "Item" })).toHaveValue("");
  });

  it("não pede um período invertido e explica o problema no campo", async () => {
    await open("/admin/almoxarifado/movimentacoes?de=2026-11-10&ate=2026-11-01");

    expect(screen.getByText("A data final precisa ser igual ou depois da inicial.")).toBeVisible();
    expect(screen.getByLabelText("Até")).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(requests).toHaveLength(0);
  });

  it("pagina por links que guardam os filtros", async () => {
    lastPage = 3;
    await open("/admin/almoxarifado/movimentacoes?tipo=ENTRADA");

    expect(await screen.findByRole("link", { name: "Página 2" })).toHaveAttribute(
      "href",
      "/admin/almoxarifado/movimentacoes?tipo=ENTRADA&pagina=2",
    );
  });

  it("oferece tentar de novo quando a lista não carrega", async () => {
    server.use(http.get("*/api/admin/inventory/movements", () => HttpResponse.error()));
    await open();

    expect(await screen.findByText("Não foi possível carregar as movimentações.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
  });

  it("abre para quem só consulta e volta para a lista de itens", async () => {
    mockMe(userFixture("ALMOXARIFADO", { permissions: ["estoque.read"] }));
    await open();

    expect(await table()).toBeVisible();
    const tabs = within(screen.getByRole("navigation", { name: "Seções do almoxarifado" }));
    expect(tabs.getByRole("link", { name: "Itens" })).toHaveAttribute(
      "href",
      "/admin/almoxarifado",
    );
    expect(tabs.getByRole("link", { name: "Movimentações" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("recusa quem não tem permissão do estoque, sem pedir nada", async () => {
    mockMe(userFixture("TESOURARIA"));
    renderAdmin("/admin/almoxarifado/movimentacoes");

    expect(
      await screen.findByRole("heading", { name: "Você não tem acesso a esta área" }),
    ).toBeVisible();
    expect(requests).toHaveLength(0);
  });
});
