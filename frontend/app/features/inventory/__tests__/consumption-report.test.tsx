import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { expectNoA11yViolations } from "../../../../test/axe";
import { mockAdminDefaults, mockMe, renderAdmin, userFixture } from "../../../../test/admin";
import { resetQueryCache, useSnapshots } from "../../../../test/fixtures";
import { server } from "../../../../test/server";
import { renderConsumptionPdf } from "../consumption-pdf";
import { consumptionEnvelope, consumptionRowFixture, listEnvelope } from "./fixtures";

/* O relatório de consumo (spec 002, US7; contracts/admin-screens.md §6). */

// A geração do PDF tem teste próprio; aqui basta saber o que a tela pede a ela
vi.mock("../consumption-pdf", async (original) => ({
  ...(await original<typeof import("../consumption-pdf")>()),
  renderConsumptionPdf: vi.fn(() => Promise.resolve(new Blob(["pdf"]))),
}));

let requests: URL[];
let exports: URL[];
let downloads: string[];
let rows: ReturnType<typeof consumptionRowFixture>[];

beforeEach(() => {
  resetQueryCache();
  window.localStorage.clear();
  useSnapshots();
  mockAdminDefaults();
  mockMe(userFixture("ALMOXARIFADO"));
  vi.mocked(renderConsumptionPdf).mockClear();
  requests = [];
  exports = [];
  downloads = [];
  rows = [
    consumptionRowFixture(),
    consumptionRowFixture({
      item: {
        id: 3,
        name: "Água sanitária",
        category: "LIMPEZA_HIGIENE",
        kind: "CONSUMO",
        unit: "GALAO",
        is_active: false,
      },
      by_month: [
        { month: 10, quantity: 0 },
        { month: 11, quantity: 1200 },
      ],
      total: 1200,
      withdrawals: 1,
    }),
  ];
  // O jsdom não cria endereços de arquivo; `saveBlob` precisa deles
  URL.createObjectURL = vi.fn(() => "blob:teste");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push(this.download);
  });
  server.use(
    http.get("*/api/admin/inventory/consumption", ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      const asked = url.searchParams.getAll("months[]").map(Number);
      return HttpResponse.json(
        consumptionEnvelope(rows, {
          year: Number(url.searchParams.get("year") ?? 2026),
          months: asked.length > 0 ? asked : [10, 11],
          whole_year: asked.length === 0,
        }),
      );
    }),
    http.get("*/api/admin/inventory/consumption/export.csv", ({ request }) => {
      exports.push(new URL(request.url));
      return new HttpResponse("Item\r\n", {
        headers: {
          "Content-Type": "text/csv; charset=UTF-8",
          "Content-Disposition": 'attachment; filename="consumo-almoxarifado-2026-10.csv"',
        },
      });
    }),
    http.get("*/api/admin/inventory/items", () => HttpResponse.json(listEnvelope([]))),
  );
});

afterEach(() => vi.restoreAllMocks());

const table = () => screen.findByRole("table", { name: "Consumo por item" });
const lastRequest = () => requests.at(-1)?.searchParams;
const button = (name: string) => screen.getByRole("button", { name });

async function open(path = "/admin/almoxarifado/relatorio") {
  const view = renderAdmin(path);
  await screen.findByRole("heading", { level: 1, name: "Relatório de consumo" });
  return view;
}

describe("/admin/almoxarifado/relatorio", () => {
  it("FR-026 mostra o consumo de cada item, mês a mês e no total", async () => {
    const { container } = await open();

    const headers = within(await table())
      .getAllByRole("columnheader")
      .map((header) => header.textContent);
    expect(headers).toEqual(["Item", "Categoria", "Unidade", "Out", "Nov", "Total usado"]);
    const row = within(await table()).getByRole("row", { name: /Água sanitária/ });
    expect(
      within(row)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual(["Água sanitáriaInativo", "Limpeza e higiene", "Galão", "0", "1.200", "1.200"]);
    expect(within(row).getByRole("link", { name: "Água sanitária" })).toHaveAttribute(
      "href",
      "/admin/almoxarifado/3",
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "Consumo de 2026 (janeiro a novembro)" }),
    ).toBeInTheDocument();
    expect(screen.getByText("2 itens com consumo · 3 saídas registradas")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Ano" })).toHaveValue("2026");
    expect(lastRequest()?.toString()).toBe("");
    await expectNoA11yViolations(container);
  });

  it("os meses marcados e os filtros vão para o endereço e para a API", async () => {
    const user = userEvent.setup();
    const { router } = await open();
    await table();

    await user.click(screen.getByRole("checkbox", { name: "novembro" }));
    await user.click(screen.getByRole("checkbox", { name: "outubro" }));
    await waitFor(() => expect(router.state.location.search).toBe("?meses=10%2C11"));
    await waitFor(() => expect(lastRequest()?.getAll("months[]")).toEqual(["10", "11"]));
    expect(
      await screen.findByRole("heading", { name: "Consumo de outubro e novembro de 2026" }),
    ).toBeInTheDocument();

    await user.selectOptions(screen.getByRole("combobox", { name: "Ano" }), "2025");
    await user.selectOptions(screen.getByRole("combobox", { name: "Categoria" }), "Descartáveis");
    await user.selectOptions(screen.getByRole("combobox", { name: "Tipo" }), "Patrimônio");
    await waitFor(() => expect(lastRequest()?.get("kind")).toBe("PATRIMONIO"));
    expect(lastRequest()?.get("year")).toBe("2025");
    expect(lastRequest()?.get("category")).toBe("DESCARTAVEIS");
    expect(router.state.location.search).toBe(
      "?ano=2025&meses=10%2C11&categoria=DESCARTAVEIS&tipo=PATRIMONIO",
    );

    await user.click(button("Ver o ano inteiro"));
    await waitFor(() => expect(lastRequest()?.getAll("months[]")).toEqual([]));
    expect(screen.getByRole("checkbox", { name: "outubro" })).not.toBeChecked();
  });

  it("com um mês só, o total dispensa a coluna do mês; endereço com lixo é ignorado", async () => {
    rows = [
      consumptionRowFixture({
        by_month: [{ month: 10, quantity: 5 }],
        total: 5,
        withdrawals: 1,
      }),
    ];
    await open("/admin/almoxarifado/relatorio?meses=10,99,x&ano=abc&categoria=nada");

    const headers = within(await table())
      .getAllByRole("columnheader")
      .map((header) => header.textContent);
    expect(headers).toEqual(["Item", "Categoria", "Unidade", "Total usado"]);
    expect(lastRequest()?.getAll("months[]")).toEqual(["10"]);
    expect(lastRequest()?.get("year")).toBeNull();
    expect(lastRequest()?.get("category")).toBeNull();
    expect(screen.getByText("1 item com consumo · 1 saída registrada")).toBeInTheDocument();
  });

  it("FR-027 baixa o PDF do período mostrado, com os filtros escritos", async () => {
    const user = userEvent.setup();
    await open("/admin/almoxarifado/relatorio?meses=10,11&categoria=DESCARTAVEIS");
    await table();

    await user.click(button("Baixar PDF"));

    await waitFor(() => expect(downloads).toEqual(["consumo-almoxarifado-2026-10_11.pdf"]));
    expect(renderConsumptionPdf).toHaveBeenCalledWith(
      expect.objectContaining({ meta: expect.objectContaining({ months: [10, 11] }) }),
      expect.objectContaining({
        period: "outubro e novembro de 2026",
        filters: ["Categoria: Descartáveis"],
      }),
    );
    expect(await screen.findByText("PDF gerado.")).toBeInTheDocument();
  });

  it("avisa quando o PDF não pode ser gerado", async () => {
    vi.mocked(renderConsumptionPdf).mockRejectedValueOnce(new Error("sem fonte"));
    const user = userEvent.setup();
    await open();
    await table();

    await user.click(button("Baixar PDF"));

    expect(await screen.findByText("Não foi possível gerar o PDF.")).toBeInTheDocument();
    expect(downloads).toEqual([]);
  });

  it("FR-027 exporta a planilha com os filtros da tela", async () => {
    const user = userEvent.setup();
    await open("/admin/almoxarifado/relatorio?meses=10&tipo=CONSUMO");
    await table();

    await user.click(button("Exportar planilha"));

    await waitFor(() => expect(downloads).toEqual(["consumo-almoxarifado-2026-10.csv"]));
    expect(exports[0]?.search).toBe("?months%5B%5D=10&kind=CONSUMO");
  });

  it("mostra a recusa do servidor ao exportar", async () => {
    server.use(
      http.get("*/api/admin/inventory/consumption/export.csv", () =>
        HttpResponse.json(
          {
            error: {
              code: "TOO_MANY_REQUESTS",
              message: "Muitas exportações. Aguarde alguns minutos.",
              details: [],
              traceId: "01",
            },
          },
          { status: 429 },
        ),
      ),
    );
    const user = userEvent.setup();
    await open();
    await table();

    await user.click(button("Exportar planilha"));

    expect(
      await screen.findByText("Muitas exportações. Aguarde alguns minutos."),
    ).toBeInTheDocument();
  });

  it("sem saídas no período, avisa e não deixa gerar arquivo", async () => {
    rows = [];
    const user = userEvent.setup();
    const { router } = await open("/admin/almoxarifado/relatorio?meses=1");

    expect(await screen.findByText("Nenhuma saída neste período.")).toBeInTheDocument();
    expect(button("Baixar PDF")).toBeDisabled();
    expect(button("Exportar planilha")).toBeDisabled();

    await user.click(button("Limpar filtros"));
    await waitFor(() => expect(router.state.location.search).toBe(""));
  });

  it("oferece tentar de novo quando o carregamento falha", async () => {
    server.use(
      http.get("*/api/admin/inventory/consumption", () => HttpResponse.json({}, { status: 500 })),
    );

    await open();

    expect(
      await screen.findByText("Não foi possível carregar o relatório.", {}, { timeout: 10_000 }),
    ).toBeInTheDocument();
    expect(button("Tentar novamente")).toBeInTheDocument();
    expect(button("Baixar PDF")).toBeDisabled();
  });

  it("quem só consulta o estoque abre o relatório pela lista de itens", async () => {
    mockMe(userFixture("TESTE", { permissions: ["estoque.read"] }));
    const user = userEvent.setup();
    const { router } = renderAdmin("/admin/almoxarifado");

    await user.click(await screen.findByRole("link", { name: "Relatório de consumo" }));

    await waitFor(() =>
      expect(router.state.location.pathname).toBe("/admin/almoxarifado/relatorio"),
    );
    expect(await table()).toBeInTheDocument();
  });

  it("quem não tem acesso ao estoque não vê o relatório", async () => {
    mockMe(userFixture("PASTORAL"));

    renderAdmin("/admin/almoxarifado/relatorio");

    expect(
      await screen.findByRole("heading", { name: "Você não tem acesso a esta área" }),
    ).toBeInTheDocument();
    expect(requests).toEqual([]);
  });
});
