import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import { formatDateTime, formatInteger } from "~/shared/format";
import { renderPdf } from "~/shared/lib/pdf";
import type { ConsumptionReport, ConsumptionRow } from "./api";
import { categoryLabels, monthShortLabel, unitLabels } from "./labels";
import { inventoryMessages } from "./messages";

/**
 * O PDF do relatório de consumo (spec 002, US7; FR-027): o fechamento do período para imprimir ou enviar. É gerado no
 * navegador com o mesmo JSON da tela (ADR-015). As linhas vêm agrupadas por categoria, na ordem da API.
 */

const { consumption: text } = inventoryMessages;

const HEADER_FILL = "#EAF3F5";
const RULE_COLOR = "#A8A29E";
/** Com mais colunas de mês que isto, a folha vai deitada. */
const PORTRAIT_MONTHS = 3;

export interface ConsumptionPdfContext {
  /** "outubro e novembro de 2026". */
  period: string;
  /** Os filtros além do período ("Categoria: Descartáveis"), já escritos. */
  filters: readonly string[];
  now: Date;
}

const number = (value: number, bold = false): TableCell => ({
  text: formatInteger(value),
  alignment: "right",
  bold,
});

/** A definição do documento, sem tocar na biblioteca: é o que os testes conferem. */
export function buildConsumptionDocument(
  report: ConsumptionReport,
  context: ConsumptionPdfContext,
): TDocumentDefinitions {
  const { months } = report.meta;
  // Um mês só: o total já é o do mês
  const monthColumns = months.length > 1 ? months : [];
  const columnCount = 3 + monthColumns.length;

  const header: TableCell[] = [
    text.columns.item,
    text.columns.unit,
    ...monthColumns.map(monthShortLabel),
    text.columns.total,
  ].map((title, index) => ({
    text: title,
    bold: true,
    fillColor: HEADER_FILL,
    alignment: index > 1 ? "right" : "left",
  }));

  const body: TableCell[][] = [header];
  let category: ConsumptionRow["item"]["category"] | null = null;

  for (const row of report.data) {
    if (row.item.category !== category) {
      category = row.item.category;
      // A linha da categoria ocupa a tabela toda; o `pdfmake` pede as células cobertas vazias
      body.push([
        { text: categoryLabels[category], bold: true, colSpan: columnCount },
        ...Array.from({ length: columnCount - 1 }, (): TableCell => ({ text: "" })),
      ]);
    }

    body.push([
      { text: row.item.name },
      { text: unitLabels[row.item.unit] },
      ...monthColumns.map((month) =>
        number(row.by_month.find((entry) => entry.month === month)?.quantity ?? 0),
      ),
      number(row.total, true),
    ]);
  }

  const lines = [
    text.periodLine(context.period),
    ...context.filters,
    text.summary(report.data.length, report.meta.withdrawals),
  ];

  const intro: Content[] = [
    { text: text.pdfTitle, style: "title" },
    ...lines.map((line): Content => ({ text: line, style: "meta" })),
    {
      text: text.generatedAt(formatDateTime(context.now)),
      style: "meta",
      margin: [0, 0, 0, 10],
    },
  ];

  return {
    pageSize: "A4",
    pageOrientation: monthColumns.length > PORTRAIT_MONTHS ? "landscape" : "portrait",
    pageMargins: [28, 32, 28, 40],
    info: { title: `${text.pdfTitle} — ${context.period}`, subject: text.pdfTitle },
    defaultStyle: { fontSize: 9, lineHeight: 1.15 },
    styles: {
      title: { fontSize: 16, bold: true, margin: [0, 0, 0, 4] },
      meta: { fontSize: 10, margin: [0, 0, 0, 2] },
    },
    content: [
      ...intro,
      {
        table: {
          headerRows: 1,
          // O nome do item fica com o espaço que sobra
          widths: ["*", "auto", ...monthColumns.map(() => "auto"), "auto"],
          body,
        },
        layout: {
          hLineColor: () => RULE_COLOR,
          vLineWidth: () => 0,
          hLineWidth: (index: number, node: { table: { body: unknown[] } }) =>
            index === 0 || index === node.table.body.length ? 0.8 : 0.4,
          paddingTop: () => 4,
          paddingBottom: () => 4,
        },
      },
      { text: text.rule, style: "meta", margin: [0, 10, 0, 0] },
    ],
    footer: (currentPage: number, pageCount: number): Content => ({
      text: `Página ${currentPage} de ${pageCount}`,
      alignment: "right",
      fontSize: 8,
      margin: [28, 12, 28, 0],
    }),
  };
}

/** `consumo-almoxarifado-2026.pdf` no ano inteiro; com meses escolhidos, `…-2026-10_11.pdf`. */
export function consumptionPdfName({
  year,
  months,
  whole_year,
}: ConsumptionReport["meta"]): string {
  const picked = whole_year ? "" : `-${months.map((m) => String(m).padStart(2, "0")).join("_")}`;
  return `consumo-almoxarifado-${year}${picked}.pdf`;
}

export function renderConsumptionPdf(
  report: ConsumptionReport,
  context: ConsumptionPdfContext,
): Promise<Blob> {
  return renderPdf(buildConsumptionDocument(report, context));
}
