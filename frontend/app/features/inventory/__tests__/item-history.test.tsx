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

const table = () => screen.findByRole("table", { name: "Histórico" });

/** O texto de cada célula, linha a linha, com os espaços que não quebram trocados por espaços comuns. */
async function rowTexts(): Promise<string[][]> {
  const [, ...rows] = within(await table()).getAllByRole("row");
  return rows.map((row) =>
    within(row)
      .getAllByRole("cell")
      .map((cell) => (cell.textContent ?? "").replace(/\s/g, " ")),
  );
}

describe("histórico do item", () => {
  it("FR-019 mostra em tabela o tipo, a quantidade com sinal, o saldo, a observação e quem fez", async () => {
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

    expect(
      within(await table())
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual(["Data e hora", "O que houve", "Quantidade", "Saldo", "Detalhes", "Quem fez"]);

    const when = "20/11/2026 às 10h00";
    const alice = "Alice Almoxarife";
    const bruno = "Bruno Saiu (inativo)";
    // "30 → 25" é para quem vê; "de 30 para 25", para quem ouve. Quem fez também está sob os detalhes: é onde aparece
    // quando a tabela é estreita e a coluna some
    expect(await rowTexts()).toEqual([
      [when, "Reativação", "—", "—", `—${alice}`, alice],
      [when, "Desativação", "—", "—", `—${bruno}`, bruno],
      [
        when,
        "Ajuste de contagem",
        "−3 pacotes",
        "25 → 22de 25 para 22",
        `Inventário${alice}`,
        alice,
      ],
      [when, "Saída", "−1 pacote", "26 → 25de 26 para 25", `—${alice}`, alice],
      [when, "Entrada", "+6 pacotes", "20 → 26de 20 para 26", `—${alice}`, alice],
      [when, "Saldo inicial", "+1.200 pacotes", "0 → 1.200de 0 para 1.200", `—${alice}`, alice],
      [when, "Cadastro", "—", "—", `Cadastrou o item${alice}`, alice],
    ]);
    // No celular, as mesmas ocorrências em linhas compactas
    expect(
      within(screen.getByRole("list", { name: "Histórico" })).getAllByRole("listitem"),
    ).toHaveLength(7);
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

    const [row] = await rowTexts();

    expect(row?.[4]).toContain(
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

    await table();
    const history = within(screen.getByRole("region", { name: "Histórico" }));

    expect(history.queryByRole("button")).not.toBeInTheDocument();
    expect(history.queryByRole("link")).not.toBeInTheDocument();
  });

  it("FR-019 troca de página no lugar, sem empilhar, e guarda a página no endereço", async () => {
    const entry = (id: number) => historyEntryFixture({ id, kind: "REATIVACAO" });
    const asked = serveHistory(
      historyEnvelope([entry(3), entry(2)], { page: 1, total: 3, last_page: 2 }),
      historyEnvelope([historyEntryFixture({ id: 1 })], { page: 2, total: 3, last_page: 2 }),
    );
    const user = userEvent.setup();
    const { router } = await openHistory();
    expect(await rowTexts()).toHaveLength(2);

    await user.click(screen.getByRole("link", { name: "Página 2" }));

    await waitFor(async () => expect(await rowTexts()).toHaveLength(1));
    expect((await rowTexts())[0]?.[1]).toBe("Cadastro");
    expect(asked).toEqual(["1", "2"]);
    expect(router.state.location.pathname + router.state.location.search).toBe(
      "/admin/almoxarifado/1?pagina=2",
    );
    // O foco continua na paginação, no mesmo ponto da tela
    expect(screen.getByRole("link", { name: "Página 2" })).toHaveFocus();
    expect(screen.getByRole("link", { name: "Página 2" })).toHaveAttribute("aria-current", "page");
  });

  it("abre direto na página do endereço", async () => {
    const asked = serveHistory(
      historyEnvelope([]),
      historyEnvelope([historyEntryFixture({ id: 1 })], { page: 2, total: 26, last_page: 2 }),
    );
    renderAdmin("/admin/almoxarifado/1?pagina=2");

    expect(await rowTexts()).toHaveLength(1);
    expect(asked).toEqual(["2"]);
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

    expect(within(await table()).getByText("Cadastrou o item")).toBeVisible();
  });

  it("aparece também para quem só consulta", async () => {
    mockMe(userFixture("ALMOXARIFADO", { permissions: ["estoque.read"] }));
    serveHistory(historyEnvelope([historyEntryFixture({ id: 1 })]));
    await openHistory();

    expect(within(await table()).getByText("Cadastrou o item")).toBeVisible();
  });
});
