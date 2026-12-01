import { describe, expect, it } from "vitest";
import type { ConsumptionReport } from "../api";
import {
  buildConsumptionDocument,
  consumptionPdfName,
  renderConsumptionPdf,
} from "../consumption-pdf";
import { describePeriod } from "../labels";
import { consumptionEnvelope, consumptionRowFixture } from "./fixtures";

/* O PDF do relatório de consumo (spec 002, US7; FR-027). */

const NOW = new Date("2026-12-01T13:00:00Z");
const CONTEXT = { period: "outubro e novembro de 2026", filters: ["Tipo: Patrimônio"], now: NOW };

function report(months: number[]): ConsumptionReport {
  const byMonth = months.map((month, index) => ({ month, quantity: index === 0 ? 1500 : 0 }));
  return consumptionEnvelope(
    [
      consumptionRowFixture({ by_month: byMonth, total: 1500 }),
      consumptionRowFixture({
        item: {
          id: 2,
          name: "Papel toalha",
          category: "DESCARTAVEIS",
          kind: "CONSUMO",
          unit: "ROLO",
          is_active: true,
        },
        by_month: byMonth,
        total: 1500,
      }),
      consumptionRowFixture({
        item: {
          id: 3,
          name: "Água sanitária",
          category: "LIMPEZA_HIGIENE",
          kind: "CONSUMO",
          unit: "GALAO",
          is_active: true,
        },
        by_month: byMonth,
        total: 1500,
      }),
    ],
    { year: 2026, months, whole_year: false },
  ) as ConsumptionReport;
}

/** Os textos de cada linha da tabela do documento. */
function tableRows(document: ReturnType<typeof buildConsumptionDocument>) {
  const content = document.content as {
    table?: { body: { text: string }[][]; widths: string[] };
  }[];
  const table = content.find((block) => block.table !== undefined)?.table;
  return {
    widths: table?.widths ?? [],
    rows: (table?.body ?? []).map((row) => row.map((cell) => cell.text)),
  };
}

describe("PDF do relatório de consumo", () => {
  it("agrupa por categoria e traz uma coluna por mês e o total", () => {
    const document = buildConsumptionDocument(report([10, 11]), CONTEXT);

    expect(tableRows(document).rows).toEqual([
      ["Item", "Unidade", "Out", "Nov", "Total usado"],
      ["Descartáveis", "", "", "", ""],
      ["Copo plástico 200 ml", "Pacote", "1.500", "0", "1.500"],
      ["Papel toalha", "Rolo", "1.500", "0", "1.500"],
      ["Limpeza e higiene", "", "", "", ""],
      ["Água sanitária", "Galão", "1.500", "0", "1.500"],
    ]);
    expect(document.pageOrientation).toBe("portrait");
    const text = JSON.stringify(document.content);
    expect(text).toContain("Período: outubro e novembro de 2026");
    expect(text).toContain("Tipo: Patrimônio");
    expect(text).toContain("3 itens com consumo · 6 saídas registradas");
    expect(text).toContain("Gerado em 01/12/2026 às 10h00");
    expect(text).toContain("Entradas e ajustes de contagem não entram.");
  });

  it("com um mês só não repete o total; com muitos meses deita a folha", () => {
    const single = buildConsumptionDocument(report([10]), CONTEXT);
    expect(tableRows(single).rows[0]).toEqual(["Item", "Unidade", "Total usado"]);
    expect(tableRows(single).widths).toEqual(["*", "auto", "auto"]);

    const year = buildConsumptionDocument(report([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), CONTEXT);
    expect(year.pageOrientation).toBe("landscape");
    expect(tableRows(year).widths).toHaveLength(15);
  });

  it("numera as páginas no rodapé", () => {
    const footer = buildConsumptionDocument(report([10]), CONTEXT).footer as (
      page: number,
      pages: number,
    ) => { text: string };

    expect(footer(1, 3).text).toBe("Página 1 de 3");
  });

  it("dá ao arquivo o nome do período", () => {
    const meta = { year: 2026, years: [2026], withdrawals: 0 };

    expect(consumptionPdfName({ ...meta, months: [1, 2], whole_year: true })).toBe(
      "consumo-almoxarifado-2026.pdf",
    );
    expect(consumptionPdfName({ ...meta, months: [1, 11], whole_year: false })).toBe(
      "consumo-almoxarifado-2026-01_11.pdf",
    );
  });

  it("escreve o período por extenso", () => {
    expect(describePeriod({ year: 2026, months: [10], whole_year: false })).toBe("outubro de 2026");
    expect(describePeriod({ year: 2026, months: [1, 3, 5], whole_year: false })).toBe(
      "janeiro, março e maio de 2026",
    );
    expect(describePeriod({ year: 2027, months: [1], whole_year: true })).toBe("2027 (janeiro)");
  });

  it("gera um arquivo PDF de verdade", async () => {
    const blob = await renderConsumptionPdf(report([10, 11]), CONTEXT);

    expect(blob.size).toBeGreaterThan(1000);
    expect(await blob.slice(0, 5).text()).toBe("%PDF-");
  }, 60_000);
});
