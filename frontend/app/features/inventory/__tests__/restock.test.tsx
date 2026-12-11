import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { expectNoA11yViolations } from "../../../../test/axe";
import { mockAdminDefaults, mockMe, renderAdmin, userFixture } from "../../../../test/admin";
import { resetQueryCache, useSnapshots } from "../../../../test/fixtures";
import { server } from "../../../../test/server";
import { historyEnvelope, itemFixture, listEnvelope, type ItemFixture } from "./fixtures";

/* O selo "Repor", o filtro e o aviso do início do painel (spec 002, US5; BR-099). */

let items: ItemFixture[];
let requests: URL[];
let summaryCalls: number;
let belowMinimum: number;

beforeEach(() => {
  resetQueryCache();
  window.localStorage.clear();
  useSnapshots();
  mockAdminDefaults();
  mockMe(userFixture("ALMOXARIFADO"));
  items = [
    itemFixture({ id: 1, name: "Copo plástico", quantity: 8, needs_restock: true }),
    itemFixture({ id: 2, name: "Detergente", quantity: 40, needs_restock: false }),
  ];
  requests = [];
  summaryCalls = 0;
  belowMinimum = 1;
  server.use(
    http.get("*/api/admin/inventory/items", ({ request }) => {
      const url = new URL(request.url);
      // O resumo do topo pede só o total: não é a lista
      if (url.searchParams.get("per_page") !== "1") requests.push(url);
      return HttpResponse.json(listEnvelope(items));
    }),
    http.get("*/api/admin/inventory/items/:id", ({ params }) =>
      HttpResponse.json({ data: items.find((item) => item.id === Number(params.id)) }),
    ),
    http.get("*/api/admin/inventory/items/:id/history", () =>
      HttpResponse.json(historyEnvelope([])),
    ),
    http.get("*/api/admin/inventory/summary", () => {
      summaryCalls++;
      return HttpResponse.json({ data: { below_minimum_count: belowMinimum } });
    }),
  );
});

const table = () => screen.findByRole("table", { name: "Itens do almoxarifado" });

describe("selo Repor", () => {
  it("BR-099 aparece em texto só na linha do item que chegou ao mínimo", async () => {
    const { container } = renderAdmin("/admin/almoxarifado");

    const low = await screen.findByRole("row", { name: /Copo plástico/ });
    expect(within(low).getByText("Repor")).toBeVisible();
    expect(within(await table()).getByRole("row", { name: /Detergente/ })).not.toHaveTextContent(
      "Repor",
    );
    await expectNoA11yViolations(container);
  });

  it.each([
    [1, true],
    [2, false],
  ])("BR-099 no detalhe do item %i, o selo segue o servidor", async (id, expected) => {
    renderAdmin(`/admin/almoxarifado/${id}`);

    await screen.findByRole("heading", { level: 1 });
    await screen.findByRole("region", { name: "Histórico" });
    expect(screen.queryAllByText("Repor")).toHaveLength(expected ? 1 : 0);
  });
});

describe("filtro Só abaixo do mínimo", () => {
  it("marca e desmarca, guardando a escolha no endereço", async () => {
    const user = userEvent.setup();
    const { router, container } = renderAdmin("/admin/almoxarifado");
    await table();
    const checkbox = screen.getByRole("checkbox", { name: "Só abaixo do mínimo" });
    expect(checkbox).not.toBeChecked();

    await user.click(checkbox);

    await waitFor(() => expect(router.state.location.search).toBe("?abaixo_do_minimo=1"));
    await waitFor(() => expect(requests.at(-1)?.searchParams.get("below_minimum")).toBe("1"));
    expect(checkbox).toBeChecked();
    await expectNoA11yViolations(container);

    // O texto também marca: rótulo e caixa são um alvo só
    await user.click(screen.getByText("Só abaixo do mínimo"));

    await waitFor(() => expect(router.state.location.search).toBe(""));
    expect(checkbox).not.toBeChecked();
  });

  it("vem marcado pelo endereço e 'Limpar filtros' o desfaz", async () => {
    items = [];
    const user = userEvent.setup();
    const { router } = renderAdmin("/admin/almoxarifado?abaixo_do_minimo=1");

    expect(await screen.findByText("Nenhum item encontrado com esses filtros.")).toBeVisible();
    expect(screen.getByRole("checkbox", { name: "Só abaixo do mínimo" })).toBeChecked();
    expect(requests.at(-1)?.searchParams.get("below_minimum")).toBe("1");

    await user.click(screen.getByRole("button", { name: "Limpar filtros" }));

    await waitFor(() => expect(router.state.location.search).toBe(""));
  });
});

describe("aviso de reposição no início do painel", () => {
  it.each([
    [1, "1 item precisa de reposição"],
    [3, "3 itens precisam de reposição"],
  ])("com %i, diz quantos são e leva à lista filtrada", async (count, text) => {
    belowMinimum = count;
    const { container } = renderAdmin("/admin");

    const card = await screen.findByRole("link", { name: new RegExp(text) });
    expect(card).toHaveAttribute("href", "/admin/almoxarifado?abaixo_do_minimo=1");
    expect(within(screen.getByRole("region", { name: "Resumo" })).getAllByRole("link")).toEqual([
      card,
    ]);
    await expectNoA11yViolations(container);
  });

  it("também aparece para quem só consulta o estoque", async () => {
    mockMe(userFixture("ALMOXARIFADO", { permissions: ["estoque.read"] }));
    renderAdmin("/admin");

    expect(await screen.findByRole("link", { name: /precisa de reposição/ })).toBeVisible();
  });

  it("não aparece quando não há nada para repor", async () => {
    belowMinimum = 0;
    renderAdmin("/admin");

    await screen.findByRole("region", { name: "Atalhos" });
    await waitFor(() => expect(summaryCalls).toBe(1));
    expect(screen.queryByRole("region", { name: "Resumo" })).not.toBeInTheDocument();
    expect(screen.queryByText(/de reposição/)).not.toBeInTheDocument();
  });

  it("quem não tem permissão do estoque não pede o resumo", async () => {
    mockMe(userFixture("TESOURARIA"));
    renderAdmin("/admin");

    await screen.findByRole("region", { name: "Atalhos" });
    expect(summaryCalls).toBe(0);
  });
});
