import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { formatDateTime, formatInteger } from "~/shared/format";
import { messages } from "~/shared/messages";
import { DataTable, type DataTableColumn } from "~/shared/ui/data-table";
import { DatePicker } from "~/shared/ui/date-picker";
import { EmptyState } from "~/shared/ui/empty-state";
import { ErrorState } from "~/shared/ui/error-state";
import { PageLinks } from "~/shared/ui/page-links";
import {
  MOVEMENT_LIST_KINDS,
  NO_MOVEMENT_FILTERS,
  inventoryMovementsQuery,
  isInvertedPeriod,
  itemPath,
  movementFiltersFromParams,
  movementsPath,
  paramsFromMovementFilters,
  type ListedMovement,
  type MovementFilters,
} from "../api";
import { authorName, formatSignedQuantity, historyKindLabels } from "../labels";
import { inventoryMessages } from "../messages";
import { inventoryTable, itemLinkClass, panelClass } from "../table-style";
import { FilterBar, FilterSelect } from "./filter-bar";
import { HistoryKindBadge } from "./history-kind-badge";
import { InventoryHeader } from "./inventory-header";
import { ItemFilter } from "./item-filter";
import { Dash, NarrowOnly, When } from "./table-cells";

const { movements: text, notAvailableName } = inventoryMessages;

/** Só o número: a unidade já está na quantidade, ao lado. */
const balanceAfter = (entry: ListedMovement) =>
  typeof entry.balance_after === "number" ? formatInteger(entry.balance_after) : <Dash />;

const columns: DataTableColumn<ListedMovement>[] = [
  {
    id: "when",
    header: text.columns.when,
    className: "whitespace-nowrap tabular-nums",
    cell: (entry) => <When value={entry.created_at} stacked />,
  },
  {
    id: "item",
    header: text.columns.item,
    className: "min-w-40 whitespace-normal",
    cell: (entry) => (
      <>
        <Link to={itemPath(entry.item.id)} className={itemLinkClass}>
          {entry.item.name}
        </Link>
        <NarrowOnly>
          <HistoryKindBadge kind={entry.kind} />
        </NarrowOnly>
      </>
    ),
  },
  {
    id: "type",
    header: text.columns.type,
    hideWhenNarrow: true,
    cell: (entry) => <HistoryKindBadge kind={entry.kind} />,
  },
  {
    id: "quantity",
    header: text.columns.quantity,
    align: "end",
    className: "font-bold whitespace-nowrap tabular-nums",
    cell: (entry) => formatSignedQuantity(entry.quantity_delta ?? 0, entry.item.unit),
  },
  {
    id: "balance",
    header: text.columns.balanceAfter,
    align: "end",
    className: "whitespace-nowrap tabular-nums",
    cell: balanceAfter,
  },
  {
    id: "note",
    header: text.columns.note,
    className: "min-w-32 wrap-anywhere whitespace-normal",
    cell: (entry) => (
      <>
        {entry.note ?? <Dash />}
        <NarrowOnly>{authorName(entry.actor)}</NarrowOnly>
      </>
    ),
  },
  {
    id: "actor",
    header: text.columns.actor,
    hideWhenNarrow: true,
    className: "min-w-28 whitespace-normal",
    cell: (entry) => authorName(entry.actor),
  },
];

/** A mesma movimentação no celular, em até quatro linhas. */
function CompactMovement({ entry }: { entry: ListedMovement }) {
  return (
    <div className="flex flex-col gap-1 text-[15px]">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <Link to={itemPath(entry.item.id)} className={itemLinkClass}>
          {entry.item.name}
        </Link>
        <HistoryKindBadge kind={entry.kind} />
      </div>
      <p className="m-0 flex flex-wrap items-baseline gap-x-2.5 tabular-nums">
        <span className="font-bold">
          {formatSignedQuantity(entry.quantity_delta ?? 0, entry.item.unit)}
        </span>
        <span className="text-sm text-muted-foreground">
          {text.columns.balanceAfter}: {balanceAfter(entry)}
        </span>
      </p>
      {entry.note ? <p className="m-0 wrap-anywhere whitespace-pre-line">{entry.note}</p> : null}
      <p className="m-0 text-sm text-muted-foreground">
        {formatDateTime(entry.created_at)} · {authorName(entry.actor)}
      </p>
    </div>
  );
}

/** Um dia do período. O texto fica no campo; o endereço recebe a data assim que ela está completa. */
function PeriodField({
  id,
  label,
  value,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  // O endereço mudou por fora do campo (voltar do navegador, "Limpar filtros"): o campo acompanha
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(value);
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <DatePicker
        id={id}
        name={id}
        value={draft}
        className="sm:w-full sm:min-w-0"
        aria-invalid={error === undefined ? undefined : true}
        aria-describedby={error === undefined ? undefined : `${id}-erro`}
        onChange={(event) => {
          setDraft(event.target.value);
          onChange(event.target.value);
        }}
      />
      {error === undefined ? null : (
        <p id={`${id}-erro`} role="alert" className="m-0 text-sm font-semibold text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Todas as entradas, saídas e ajustes (contracts/admin-screens.md §5). Os filtros e a página moram na URL, em pt-BR. É
 * uma tela só de consulta: o lançamento errado se corrige com outra movimentação, no item (BR-098).
 */
export function MovementsList() {
  const [params, setParams] = useSearchParams();
  const filters = movementFiltersFromParams(params);
  const inverted = isInvertedPeriod(filters);
  const query = useQuery({ ...inventoryMovementsQuery(filters), enabled: !inverted });
  const actors = query.data?.meta.actors ?? [];

  /** Todo filtro novo volta à primeira página. */
  function apply(change: Partial<MovementFilters>): void {
    setParams(
      (current) =>
        paramsFromMovementFilters({ ...movementFiltersFromParams(current), page: 1, ...change }),
      { replace: true },
    );
  }

  const active = paramsFromMovementFilters({ ...filters, page: 1 }).size;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <title>{`${text.title} — Painel PIBLS`}</title>
      <InventoryHeader title={text.title} subtitle={text.subtitle} />

      <section aria-label={text.caption} className={panelClass}>
        <FilterBar
          fieldsClassName="md:grid-cols-3 xl:grid-cols-[repeat(3,1fr)_1.4fr_1.2fr]"
          active={active}
          filtered={active > 0}
          onClear={() => apply(NO_MOVEMENT_FILTERS)}
        >
          <PeriodField
            id="de"
            label={text.from}
            value={filters.from}
            onChange={(from) => apply({ from })}
          />
          <PeriodField
            id="ate"
            label={text.to}
            value={filters.to}
            error={inverted ? text.periodError : undefined}
            onChange={(to) => apply({ to })}
          />
          <FilterSelect
            id="f-tipo-mov"
            name="tipo"
            label={text.type}
            value={filters.kind ?? ""}
            options={[
              ["", text.allTypes],
              ...MOVEMENT_LIST_KINDS.map((kind) => [kind, historyKindLabels[kind]] as const),
            ]}
            onChange={(value) =>
              apply({ kind: MOVEMENT_LIST_KINDS.find((kind) => kind === value) ?? null })
            }
          />
          <ItemFilter itemId={filters.itemId} onSelect={(itemId) => apply({ itemId })} />
          <FilterSelect
            id="f-autor"
            name="autor"
            label={text.actor}
            value={filters.actorId === null ? "" : String(filters.actorId)}
            options={[
              ["", text.allActors],
              // O autor do endereço continua escolhido enquanto a lista de autores não chega
              ...(filters.actorId !== null && !actors.some((actor) => actor.id === filters.actorId)
                ? [[String(filters.actorId), notAvailableName] as const]
                : []),
              ...actors.map((actor) => [String(actor.id), authorName(actor)] as const),
            ]}
            onChange={(value) => apply({ actorId: value === "" ? null : Number(value) })}
          />
        </FilterBar>

        {inverted ? (
          <p className="m-0 px-5 py-6 text-muted-foreground">{text.fixPeriod}</p>
        ) : query.isError ? (
          <div className="p-5">
            <ErrorState
              message={text.loadError}
              onRetry={() => void query.refetch()}
              retrying={query.isFetching}
            />
          </div>
        ) : (
          <>
            <DataTable
              caption={text.caption}
              columns={columns}
              rows={query.data?.data ?? []}
              getRowId={(entry) => entry.id}
              isLoading={query.isPending}
              empty={<EmptyState title={text.empty} />}
              renderCompact={(entry) => <CompactMovement entry={entry} />}
              className={inventoryTable}
            />
            {query.data ? (
              <div className="border-t border-border empty:hidden">
                <PageLinks
                  page={query.data.meta.page}
                  lastPage={query.data.meta.last_page}
                  total={query.data.meta.total}
                  perPage={query.data.meta.per_page}
                  hrefFor={(page) => movementsPath({ ...filters, page })}
                />
              </div>
            ) : null}
          </>
        )}
      </section>
      <p className="sr-only" aria-live="polite">
        {query.isFetching && !query.isPending ? messages.common.loading : ""}
      </p>
    </div>
  );
}
