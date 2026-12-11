import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { formatDateTime, formatInteger } from "~/shared/format";
import { isApiError } from "~/shared/http/errors";
import { messages } from "~/shared/messages";
import { DataTable, type DataTableColumn } from "~/shared/ui/data-table";
import { ErrorState } from "~/shared/ui/error-state";
import { PageLinks } from "~/shared/ui/page-links";
import {
  HISTORY_FIELDS,
  historyPageFromParams,
  inventoryHistoryQuery,
  itemPath,
  type FieldValue,
  type HistoryField,
  type InventoryHistoryEntry,
  type InventoryItem,
} from "../api";
import {
  CONSERVATION_STATES,
  INVENTORY_CATEGORIES,
  INVENTORY_ITEM_KINDS,
  INVENTORY_UNITS,
  authorName,
  categoryLabels,
  conservationLabels,
  formatSignedQuantity,
  itemKindLabels,
  unitLabels,
  type InventoryUnit,
} from "../labels";
import { inventoryMessages } from "../messages";
import { inventoryTable, panelClass } from "../table-style";
import { HistoryKindBadge } from "./history-kind-badge";
import { Dash, NarrowOnly, When } from "./table-cells";

const { history: text } = inventoryMessages;

/** O rótulo de um código de lista fixa; um código que a tela não conhece aparece como veio. */
function translate<T extends string>(
  codes: readonly T[],
  labels: Record<T, string>,
  value: string,
): string {
  const code = codes.find((candidate) => candidate === value);
  return code === undefined ? value : labels[code];
}

function describeValue(field: HistoryField, value: FieldValue): string {
  if (value === null || value === "") return text.emptyValue;
  if (typeof value === "number") return formatInteger(value);

  switch (field) {
    case "category":
      return text.quoted(translate(INVENTORY_CATEGORIES, categoryLabels, value));
    case "kind":
      return text.quoted(translate(INVENTORY_ITEM_KINDS, itemKindLabels, value));
    case "unit":
      return text.quoted(translate(INVENTORY_UNITS, unitLabels, value));
    case "conservation_state":
      return text.quoted(translate(CONSERVATION_STATES, conservationLabels, value));
    default:
      return text.quoted(value);
  }
}

/** O que a coluna "Detalhes" diz: uma frase por campo alterado (na ordem do formulário), o cadastro ou a observação. */
function detailLines(entry: InventoryHistoryEntry): string[] {
  if (entry.kind === "CADASTRO") return [text.created];
  if (entry.kind !== "ALTERACAO") return entry.note ? [entry.note] : [];

  return HISTORY_FIELDS.flatMap((field) => {
    const change = entry.changes?.[field];
    return change === undefined
      ? []
      : [
          text.changed(
            text.fields[field],
            describeValue(field, change.before),
            describeValue(field, change.after),
          ),
        ];
  });
}

function Details({ entry }: { entry: InventoryHistoryEntry }) {
  return detailLines(entry).map((line) => (
    <p key={line} className="m-0 wrap-anywhere whitespace-pre-line">
      {line}
    </p>
  ));
}

/** "30 → 25" para quem vê; "de 30 para 25" para quem ouve. */
function Balance({ entry }: { entry: InventoryHistoryEntry }) {
  const { balance_before: before, balance_after: after } = entry;
  if (before == null || after == null) return <Dash />;

  return (
    <>
      <span aria-hidden="true">
        <span className="text-muted-foreground">{formatInteger(before)} → </span>
        {formatInteger(after)}
      </span>
      <span className="sr-only">{text.balance(formatInteger(before), formatInteger(after))}</span>
    </>
  );
}

/** Cadastro, alteração e situação não mexem no saldo: não têm quantidade. */
function Quantity({ entry, unit }: { entry: InventoryHistoryEntry; unit: InventoryUnit }) {
  if (entry.quantity_delta == null) return <Dash />;
  return <span className="font-bold">{formatSignedQuantity(entry.quantity_delta, unit)}</span>;
}

const columnsFor = (unit: InventoryUnit): DataTableColumn<InventoryHistoryEntry>[] => [
  {
    id: "when",
    header: text.columns.when,
    className: "whitespace-nowrap tabular-nums",
    cell: (entry) => <When value={entry.created_at} />,
  },
  {
    id: "type",
    header: text.columns.type,
    cell: (entry) => <HistoryKindBadge kind={entry.kind} />,
  },
  {
    id: "quantity",
    header: text.columns.quantity,
    align: "end",
    className: "whitespace-nowrap tabular-nums",
    cell: (entry) => <Quantity entry={entry} unit={unit} />,
  },
  {
    id: "balance",
    header: text.columns.balance,
    align: "end",
    className: "whitespace-nowrap tabular-nums",
    cell: (entry) => <Balance entry={entry} />,
  },
  {
    id: "details",
    header: text.columns.details,
    className: "min-w-40 whitespace-normal",
    cell: (entry) => (
      <>
        {detailLines(entry).length === 0 ? <Dash /> : <Details entry={entry} />}
        <NarrowOnly>{authorName(entry.actor)}</NarrowOnly>
      </>
    ),
  },
  {
    id: "actor",
    header: text.columns.actor,
    hideWhenNarrow: true,
    className: "min-w-32 whitespace-normal",
    cell: (entry) => authorName(entry.actor),
  },
];

/** A mesma ocorrência no celular, em até três linhas. */
function CompactEntry({ entry, unit }: { entry: InventoryHistoryEntry; unit: InventoryUnit }) {
  return (
    <div className="flex flex-col gap-1.5 text-[15px]">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <HistoryKindBadge kind={entry.kind} />
        {entry.quantity_delta == null ? null : (
          <span className="flex items-baseline gap-2.5 tabular-nums">
            <Quantity entry={entry} unit={unit} />
            <span className="text-sm">
              <Balance entry={entry} />
            </span>
          </span>
        )}
      </div>
      <Details entry={entry} />
      <p className="m-0 text-sm text-muted-foreground">
        {formatDateTime(entry.created_at)} · {authorName(entry.actor)}
      </p>
    </div>
  );
}

/**
 * O histórico do item (contracts/admin-screens.md §3): uma tabela com quem fez o quê e quando, da ocorrência mais recente
 * para a mais antiga, uma página por vez. Só leitura: nenhuma ocorrência se altera ou se apaga (BR-098). As quantidades
 * aparecem na unidade atual do item.
 */
export function ItemHistory({ item }: { item: InventoryItem }) {
  const [params] = useSearchParams();
  const query = useQuery(inventoryHistoryQuery(item.id, historyPageFromParams(params)));

  return (
    <section aria-labelledby="i-historico" className={panelClass}>
      <div className="border-b border-border px-4 py-4 md:px-5">
        <h2 id="i-historico" className="m-0 text-xl font-extrabold tracking-tight">
          {text.title}
        </h2>
        <p className="m-0 text-[15px] text-muted-foreground">{text.subtitle}</p>
      </div>

      {query.isError ? (
        <div className="p-5">
          <ErrorState
            headingLevel="h3"
            title={text.loadError}
            message={isApiError(query.error) ? query.error.message : messages.errors.generic}
            onRetry={() => void query.refetch()}
            retrying={query.isFetching}
          />
        </div>
      ) : (
        <>
          <DataTable
            caption={text.title}
            columns={columnsFor(item.unit)}
            rows={query.data?.data ?? []}
            getRowId={(entry) => entry.id}
            isLoading={query.isPending}
            renderCompact={(entry) => <CompactEntry entry={entry} unit={item.unit} />}
            className={inventoryTable}
          />
          {query.data ? (
            <div className="border-t border-border empty:hidden">
              <PageLinks
                page={query.data.meta.page}
                lastPage={query.data.meta.last_page}
                total={query.data.meta.total}
                perPage={query.data.meta.per_page}
                hrefFor={(page) => itemPath(item.id, page)}
                keepScroll
              />
            </div>
          ) : null}
        </>
      )}
      <p className="sr-only" aria-live="polite">
        {query.isFetching && !query.isPending ? messages.common.loading : ""}
      </p>
    </section>
  );
}
