import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import { formatDateTime, formatDate } from "~/shared/format";
import { renderPdf } from "~/shared/lib/pdf";
import type { AdminEvent } from "./admin-api";
import { formatWhen } from "./event-presentation";
import { registrationColumns, type RegistrationColumn } from "./registration-columns";
import type { AdminRegistration } from "./registrations-api";

/**
 * O PDF das inscrições (FR-061, SC-014), gerado no navegador a partir do mesmo JSON da lista, para não depender do
 * `memory_limit` nem do tempo de execução da hospedagem (ADR-015): A4 paisagem, cabeçalho com título, data e local do
 * evento e a data de geração, e as mesmas colunas do CSV. Sem inscrições, o arquivo traz só o cabeçalho da tabela.
 *
 * O `pdfmake` e as fontes dele (cerca de 1 MB) só entram quando a pessoa clica em "Exportar PDF" (`renderPdf`).
 */

export type PdfEvent = Pick<
  AdminEvent,
  "title" | "starts_at" | "ends_at" | "location" | "has_minors" | "form_schema" | "max_spots"
> &
  Partial<Pick<AdminEvent, "form_model">>;

const HEADER_FILL = "#EAF3F5";
const RULE_COLOR = "#A8A29E";

const FONT_SIZE = 9;
const CELL_PADDING = 4;
const PAGE_MARGIN = 28;
/** A largura útil do A4 deitado (841,89 pt), sem as margens. */
const TABLE_WIDTH = 841.89 - 2 * PAGE_MARGIN;

/** Colunas de conteúdo curto e previsível: largura fixa, em pontos, com a fonte de 9. */
const FIXED_WIDTHS: Partial<Record<string, number>> = {
  created_at: 54,
  phone: 74,
  guardian_phone: 74,
  "answer-familia": 40,
  "answer-faixa_etaria": 56,
};
/** Quanto do espaço que sobra cada coluna de texto recebe; as que não estão aqui recebem 1. */
const FLEX_WEIGHTS: Partial<Record<string, number>> = {
  participant_name: 1.3,
  email: 1.6,
  guardian_name: 1.2,
  "answer-participante": 1.25,
  "answer-contribuicao": 1.8,
  "answer-acompanhantes": 1.6,
};
/** O mínimo de uma coluna de peso 1. Se não couber, a tabela inteira (fonte, margens e colunas) diminui. */
const MIN_FLEX_WIDTH = 40;

/**
 * As larguras das colunas, em pontos, somando sempre a largura da folha. Não dá para usar `"*"` do `pdfmake`: ele iguala
 * todas à coluna com a palavra mais comprida (um e-mail, por exemplo) e a tabela passa da borda. Com número, ele quebra
 * a palavra dentro da coluna.
 */
function tableMetrics(columns: readonly RegistrationColumn[]): { scale: number; widths: number[] } {
  const weightOf = (id: string) => FLEX_WEIGHTS[id] ?? 1;
  const padding = 2 * CELL_PADDING * columns.length;
  const fixed = columns.reduce((sum, { id }) => sum + (FIXED_WIDTHS[id] ?? 0), 0);
  const weights = columns.reduce(
    (sum, { id }) => (FIXED_WIDTHS[id] === undefined ? sum + weightOf(id) : sum),
    0,
  );

  const scale = Math.min(1, TABLE_WIDTH / (padding + fixed + weights * MIN_FLEX_WIDTH));
  const unit = (TABLE_WIDTH - (padding + fixed) * scale) / weights;

  return {
    scale,
    widths: columns.map(({ id }) => {
      const width = FIXED_WIDTHS[id];
      return width === undefined ? unit * weightOf(id) : width * scale;
    }),
  };
}

/** `inscritos-<slug>-AAAAMMDD.pdf`, com a data de hoje em São Paulo (a mesma regra do CSV). */
export function pdfFilename(slug: string, now: Date): string {
  const [day, month, year] = formatDate(now).split("/");
  return `inscritos-${slug}-${year}${month}${day}.pdf`;
}

/** Quantas vagas estão preenchidas, na frase do cabeçalho. */
function spotsLine(filled: number, total: number | null | undefined): string {
  return total === null || total === undefined
    ? `${filled} ${filled === 1 ? "inscrito" : "inscritos"}`
    : `${filled} de ${total} vagas preenchidas`;
}

/** A definição do documento, sem tocar na biblioteca: é o que os testes conferem. */
export function buildRegistrationsDocument(
  event: PdfEvent,
  registrations: readonly AdminRegistration[],
  now: Date,
): TDocumentDefinitions {
  const columns = registrationColumns(event);
  const { scale, widths } = tableMetrics(columns);

  const header: TableCell[] = columns.map((column) => ({
    text: column.header,
    bold: true,
    fillColor: HEADER_FILL,
  }));
  const body: TableCell[][] = [
    header,
    ...registrations.map((registration) =>
      columns.map((column): TableCell => ({ text: column.text(registration) })),
    ),
  ];

  const intro: Content[] = [
    { text: event.title, style: "title" },
    { text: formatWhen(event.starts_at, event.ends_at), style: "meta" },
    { text: `Local: ${event.location}`, style: "meta" },
    {
      text: `${spotsLine(registrations.length, event.max_spots)} · Gerado em ${formatDateTime(now)}`,
      style: "meta",
      margin: [0, 0, 0, 10],
    },
  ];

  return {
    pageSize: "A4",
    pageOrientation: "landscape",
    pageMargins: [PAGE_MARGIN, 32, PAGE_MARGIN, 40],
    info: { title: `Inscritos — ${event.title}`, subject: "Inscrições do evento" },
    defaultStyle: { fontSize: FONT_SIZE, lineHeight: 1.15 },
    styles: {
      title: { fontSize: 16, bold: true, margin: [0, 0, 0, 4] },
      meta: { fontSize: 10, margin: [0, 0, 0, 2] },
    },
    content: [
      ...intro,
      {
        fontSize: FONT_SIZE * scale,
        table: {
          headerRows: 1,
          widths,
          body,
        },
        layout: {
          hLineColor: () => RULE_COLOR,
          vLineWidth: () => 0,
          hLineWidth: (index: number, node: { table: { body: unknown[] } }) =>
            index === 0 || index === node.table.body.length ? 0.8 : 0.4,
          paddingLeft: () => CELL_PADDING * scale,
          paddingRight: () => CELL_PADDING * scale,
          paddingTop: () => 4,
          paddingBottom: () => 4,
        },
      },
    ],
    footer: (currentPage: number, pageCount: number): Content => ({
      text: `Página ${currentPage} de ${pageCount}`,
      alignment: "right",
      fontSize: 8,
      margin: [PAGE_MARGIN, 12, PAGE_MARGIN, 0],
    }),
  };
}

/** Gera o PDF das inscrições e o devolve como arquivo para baixar. */
export function renderRegistrationsPdf(
  event: PdfEvent,
  registrations: readonly AdminRegistration[],
  now: Date = new Date(),
): Promise<Blob> {
  return renderPdf(buildRegistrationsDocument(event, registrations, now));
}
