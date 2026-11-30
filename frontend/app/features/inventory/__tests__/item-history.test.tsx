import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { expectNoA11yViolations } from "../../../../test/axe";
import { mockAdminDefaults, mockMe, renderAdmin, userFixture } from "../../../../test/admin";
import { resetQueryCache, useSnapshots } from "../../../../test/fixtures";
import { server } from "../../../../test/server";
import { historyEntryFixture, historyEnvelope, itemFixture } from "./fixtures";

/* O histórico no detalhe do item (spec 002, US3; contracts/admin-screens.md §3). */

const GONE = { id: 9, name: "Bruno Saiu", is_active: false };

beforeEach(() => {
  resetQueryCache();
  window.localStorage.clear();
  useSnapshots();
  mockAdminDefaults();
  mockMe(userFixture("ALMOXARIFADO"));
  server.use(
    http.get("*/api/admin/inventory/items", () => HttpResponse.json({ data: [], meta: {} })),
    http.get("*/api/admin/inventory/items/:id", () => HttpResponse.json({ data: itemFixture() })),
  );
});

/** Cada página do histórico, na ordem; registra as páginas pedidas. */
function serveHistory(...pages: ReturnType<typeof historyEnvelope>[]) {
  const asked: string[] = [];
  server.use(
    http.get("*/api/admin/inventory/items/:id/history", ({ request }) => {
      const page = new URL(request.url).searchParams.get("page") ?? "1";
      asked.push(page);
      return HttpResponse.json(pages[Number(page) - 1]);
    }),
  );
  return asked;
}

async function openHistory() {
  const view = renderAdmin("/admin/almoxarifado/1");
  await screen.findByRole("heading", { level: 2, name: "Histórico" });
  return view;
}

/** O texto de cada ocorrência, com os espaços que não quebram trocados por espaços comuns. */
async function entryTexts(): Promise<string[]> {
  await screen.findAllByRole("listitem");
  const list = screen.getByRole("heading", { level: 2, name: "Histórico" }).closest("section");
  return within(list as HTMLElement)
    .getAllByRole("listitem")
    .map((item) => (item.textContent ?? "").replace(/\s/g, " "));
}

describe("histórico do item", () => {
  it("mostra cada tipo com o rótulo, a quantidade com sinal, o saldo, a observação e quem fez", async () => {
    serveHistory(
      historyEnvelope([
        historyEntryFixture({ id: 8, kind: "REATIVACAO" }),
        historyEntryFixture({ id: 7, kind: "DESATIVACAO", actor: GONE }),
        historyEntryFixture({
          id: 6,
          kind: "AJUSTE",
          quantity_delta: -3,
          balance_before: 25,
          balance_after: 22,
          note: "Inventário",
        }),
        historyEntryFixture({
          id: 5,
          kind: "SAIDA",
          quantity_delta: -1,
          balance_before: 26,
          balance_after: 25,
        }),
        historyEntryFixture({
          id: 4,
          kind: "ENTRADA",
          quantity_delta: 6,
          balance_before: 20,
          balance_after: 26,
        }),
        historyEntryFixture({
          id: 2,
          kind: "SALDO_INICIAL",
          quantity_delta: 1200,
          balance_before: 0,
          balance_after: 1200,
        }),
        historyEntryFixture({
          id: 1,
          kind: "CADASTRO",
          changes: { name: { before: null, after: "Copo plástico 200 ml" } },
        }),
      ]),
    );
    const { container } = await openHistory();

    const texts = await entryTexts();
    const by = "por Alice Almoxarife · 20/11/2026 às 10h00";

    expect(texts).toEqual([
      `Reativação${by}`,
      "Desativaçãopor Bruno Saiu (inativo) · 20/11/2026 às 10h00",
      `Ajuste de contagem−3 pacotesde 25 para 22Inventário${by}`,
      `Saída−1 pacotede 26 para 25${by}`,
      `Entrada+6 pacotesde 20 para 26${by}`,
      `Saldo inicial+1.200 pacotesde 0 para 1.200${by}`,
      `CadastroCadastrou o item${by}`,
    ]);
    await expectNoA11yViolations(container);
  });

  it("mostra cada campo alterado com o rótulo e os nomes em português", async () => {
    serveHistory(
      historyEnvelope([
        historyEntryFixture({
          id: 3,
          kind: "ALTERACAO",
          changes: {
            // Fora de ordem de propósito: a tela segue a ordem do formulário
            notes: { before: "Guardar longe da umidade", after: null },
            location: { before: "Cantina", after: "Almoxarifado" },
            category: { before: "OUTROS", after: "COPA_COZINHA" },
            unit: { before: "CAIXA", after: "PACOTE" },
            minimum_quantity: { before: null, after: 1000 },
          },
        }),
      ]),
    );
    await openHistory();

    const [text] = await entryTexts();

    expect(text).toContain(
      "Alterou Categoria: “Outros” → “Copa e cozinha”" +
        "Alterou Unidade: “Caixa” → “Pacote”" +
        "Alterou Local: “Cantina” → “Almoxarifado”" +
        "Alterou Estoque mínimo: vazio → 1.000" +
        "Alterou Observações: “Guardar longe da umidade” → vazio",
    );
  });

  it("BR-098 não oferece editar nem apagar ocorrência", async () => {
    serveHistory(historyEnvelope([historyEntryFixture({ id: 1 })]));
    await openHistory();

    const entry = (await screen.findByText("Cadastrou o item")).closest("li") as HTMLElement;

    expect(within(entry).queryByRole("button")).not.toBeInTheDocument();
    expect(within(entry).queryByRole("link")).not.toBeInTheDocument();
  });

  it("'Ver anteriores' busca a página seguinte, leva o foco a ela e some no fim", async () => {
    const entry = (id: number) => historyEntryFixture({ id, kind: "REATIVACAO" });
    const asked = serveHistory(
      historyEnvelope([entry(3), entry(2)], { page: 1, total: 3, last_page: 2 }),
      // A segunda repete a última linha, como acontece quando alguém lança entre as duas
      historyEnvelope([entry(2), historyEntryFixture({ id: 1 })], {
        page: 2,
        total: 4,
        last_page: 2,
      }),
    );
    const user = userEvent.setup();
    await openHistory();
    expect(await entryTexts()).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: "Ver anteriores" }));

    await waitFor(async () => expect(await entryTexts()).toHaveLength(3));
    expect(asked).toEqual(["1", "2"]);
    expect(screen.getByText("Cadastrou o item").closest("li")).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Ver anteriores" })).not.toBeInTheDocument();
  });

  it("na falha, explica e deixa tentar de novo", async () => {
    let calls = 0;
    server.use(
      http.get("*/api/admin/inventory/items/:id/history", () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { error: { code: "SERVER_ERROR", message: "Algo deu errado.", traceId: "t" } },
              { status: 500 },
            )
          : HttpResponse.json(historyEnvelope([historyEntryFixture({ id: 1 })]));
      }),
    );
    const user = userEvent.setup();
    await openHistory();

    expect(await screen.findByText("Não foi possível carregar o histórico.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Tentar novamente" }));

    expect(await screen.findByText("Cadastrou o item")).toBeVisible();
  });

  it("aparece também para quem só consulta", async () => {
    mockMe(userFixture("ALMOXARIFADO", { permissions: ["estoque.read"] }));
    serveHistory(historyEnvelope([historyEntryFixture({ id: 1 })]));
    await openHistory();

    expect(await screen.findByText("Cadastrou o item")).toBeVisible();
  });
});
