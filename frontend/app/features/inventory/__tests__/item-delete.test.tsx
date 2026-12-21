import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { mockAdminDefaults, mockMe, renderAdmin, userFixture } from "../../../../test/admin";
import { expectNoA11yViolations } from "../../../../test/axe";
import { resetQueryCache, useSnapshots } from "../../../../test/fixtures";
import { server } from "../../../../test/server";
import { inventoryRuleMessages } from "../messages";
import { historyEnvelope, itemFixture, listEnvelope } from "./fixtures";

/* Excluir o item cadastrado por engano (BR-102, ADR-030). */

let deletions: number;

beforeEach(() => {
  resetQueryCache();
  window.localStorage.clear();
  useSnapshots();
  mockAdminDefaults();
  mockMe(userFixture("ALMOXARIFADO"));
  deletions = 0;
  server.use(
    http.get("*/sanctum/csrf-cookie", () => new HttpResponse(null, { status: 204 })),
    http.get("*/api/admin/inventory/items", () => HttpResponse.json(listEnvelope([]))),
    http.get("*/api/admin/inventory/items/:id", () => HttpResponse.json({ data: itemFixture() })),
    http.get("*/api/admin/inventory/items/:id/history", () =>
      HttpResponse.json(historyEnvelope([])),
    ),
  );
});

async function openDialog() {
  const user = userEvent.setup();
  const view = renderAdmin("/admin/almoxarifado/1");
  await user.click(await screen.findByRole("button", { name: "Excluir" }));
  const dialog = await screen.findByRole("alertdialog", {
    name: "Excluir Copo plástico 200 ml?",
  });
  return { user, dialog, ...view };
}

describe("exclusão do item", () => {
  it("BR-102 pede confirmação, exclui e volta para a lista", async () => {
    server.use(
      http.delete("*/api/admin/inventory/items/:id", () => {
        deletions += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user, dialog } = await openDialog();

    expect(within(dialog).getByText(/não dá para desfazer/)).toBeVisible();
    expect(deletions).toBe(0);
    await expectNoA11yViolations(dialog);
    await user.click(within(dialog).getByRole("button", { name: "Excluir" }));

    expect(await screen.findByText("Item excluído.")).toBeVisible();
    expect(await screen.findByRole("heading", { level: 1, name: "Almoxarifado" })).toBeVisible();
    expect(deletions).toBe(1);
  });

  it("BR-102 mostra no diálogo a recusa de item com movimentação", async () => {
    server.use(
      http.delete("*/api/admin/inventory/items/:id", () =>
        HttpResponse.json(
          {
            error: {
              code: "ITEM_HAS_MOVEMENTS",
              message: inventoryRuleMessages.itemHasMovements,
              details: [],
              traceId: "t",
            },
          },
          { status: 409 },
        ),
      ),
    );
    const { user, dialog } = await openDialog();

    await user.click(within(dialog).getByRole("button", { name: "Excluir" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      inventoryRuleMessages.itemHasMovements,
    );
    // O diálogo continua aberto, na tela do item
    expect(dialog).toBeVisible();
    expect(screen.queryByRole("heading", { level: 1, name: "Almoxarifado" })).toBeNull();
  });
});
