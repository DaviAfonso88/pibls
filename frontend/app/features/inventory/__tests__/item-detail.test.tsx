import { screen } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { mockAdminDefaults, mockMe, renderAdmin, userFixture } from "../../../../test/admin";
import { resetQueryCache, useSnapshots } from "../../../../test/fixtures";
import { server } from "../../../../test/server";
import { historyEnvelope, itemFixture, type ItemFixture } from "./fixtures";

/* A autoria no detalhe do item (spec 002, US3; FR-019). */

beforeEach(() => {
  resetQueryCache();
  window.localStorage.clear();
  useSnapshots();
  mockAdminDefaults();
  mockMe(userFixture("ALMOXARIFADO"));
});

async function openDetail(overrides: Partial<ItemFixture>) {
  server.use(
    http.get("*/api/admin/inventory/items/:id", () =>
      HttpResponse.json({ data: itemFixture(overrides) }),
    ),
    http.get("*/api/admin/inventory/items/:id/history", () =>
      HttpResponse.json(historyEnvelope([])),
    ),
  );
  renderAdmin("/admin/almoxarifado/1");
  await screen.findByRole("heading", { level: 1, name: "Copo plástico 200 ml" });
}

describe("autoria no detalhe", () => {
  it("diz quem cadastrou e quem fez a última alteração, no horário de São Paulo", async () => {
    await openDetail({
      created_at: "2026-11-20T13:05:00Z",
      updated_by: { id: 9, name: "Bruno Almoxarife", is_active: true },
      // Já é dia 21 em UTC, ainda é dia 20 em São Paulo
      updated_at: "2026-11-21T01:30:00Z",
    });

    expect(
      screen.getByText("Cadastrado por Alice Almoxarife em 20/11/2026 às 10h05"),
    ).toBeVisible();
    expect(
      screen.getByText("Última alteração por Bruno Almoxarife em 20/11/2026 às 22h30"),
    ).toBeVisible();
  });

  it('marca com "(inativo)" a conta desativada', async () => {
    await openDetail({ created_by: { id: 9, name: "Bruno Saiu", is_active: false } });

    expect(
      screen.getByText("Cadastrado por Bruno Saiu (inativo) em 20/11/2026 às 10h00"),
    ).toBeVisible();
  });
});
