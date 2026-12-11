import { screen } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { expectNoA11yViolations } from "../../../../test/axe";
import { mockAdminDefaults, mockMe, renderAdmin, userFixture } from "../../../../test/admin";
import { resetQueryCache, useSnapshots } from "../../../../test/fixtures";
import { server } from "../../../../test/server";
import {
  historyEntryFixture,
  historyEnvelope,
  itemFixture,
  listEnvelope,
  type ItemFixture,
} from "./fixtures";

/* Quem só consulta o estoque (spec 002, US4): nenhuma tela oferece escrita; a API recusa de qualquer jeito (BR-076). */

const WRITE_BUTTONS = [
  "Desativar",
  "Reativar",
  "Excluir",
  "Entrada",
  "Saída",
  "Ajuste de contagem",
];

let items: ItemFixture[];

beforeEach(() => {
  resetQueryCache();
  window.localStorage.clear();
  useSnapshots();
  mockAdminDefaults();
  mockMe(userFixture("ALMOXARIFADO", { roles: ["PASTORAL"], permissions: ["estoque.read"] }));
  items = [itemFixture()];
  server.use(
    http.get("*/api/admin/inventory/items", () => HttpResponse.json(listEnvelope(items))),
    http.get("*/api/admin/inventory/items/:id", () => HttpResponse.json({ data: items[0] })),
    http.get("*/api/admin/inventory/items/:id/history", () =>
      HttpResponse.json(historyEnvelope([historyEntryFixture()])),
    ),
  );
});

function expectNoWriteControls() {
  for (const name of WRITE_BUTTONS) {
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  }
  for (const name of ["Novo item", "Editar", "Cadastrar o primeiro item"]) {
    expect(screen.queryByRole("link", { name })).not.toBeInTheDocument();
  }
}

describe("almoxarifado só para consulta", () => {
  it("mostra a lista sem oferecer cadastro", async () => {
    const { container } = renderAdmin("/admin/almoxarifado");

    expect((await screen.findAllByRole("link", { name: "Copo plástico 200 ml" }))[0]).toBeVisible();
    expectNoWriteControls();
    await expectNoA11yViolations(container);
  });

  it("não convida a cadastrar quando a lista está vazia", async () => {
    items = [];
    renderAdmin("/admin/almoxarifado");

    expect(await screen.findByText("Nenhum item cadastrado ainda.")).toBeVisible();
    expectNoWriteControls();
  });

  it.each([
    ["ativo", true],
    ["inativo", false],
  ])("mostra o item %s e o histórico sem botões de escrita", async (_, active) => {
    items = [itemFixture({ is_active: active, quantity: active ? 30 : 0 })];
    renderAdmin("/admin/almoxarifado/1");

    expect((await screen.findAllByText("Cadastrou o item"))[0]).toBeVisible();
    expect(screen.getByText(/^Cadastrado por Alice Almoxarife/)).toBeVisible();
    expectNoWriteControls();
    expect(screen.queryByText("Reative o item para movimentar.")).not.toBeInTheDocument();
  });

  it.each(["/admin/almoxarifado/novo", "/admin/almoxarifado/1/editar"])(
    "recusa o formulário em %s",
    async (path) => {
      renderAdmin(path);

      expect(
        await screen.findByRole("heading", { name: "Você não tem acesso a esta área" }),
      ).toBeVisible();
    },
  );
});
