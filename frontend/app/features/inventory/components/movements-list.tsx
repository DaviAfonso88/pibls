import { useQuery } from "@tanstack/react-query";
import { ArrowLeftIcon } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { formatDateTime } from "~/shared/format";
import { messages } from "~/shared/messages";
import { Button } from "~/shared/ui/button";
import { DataTable, type DataTableColumn } from "~/shared/ui/data-table";
import { DatePicker } from "~/shared/ui/date-picker";
import { EmptyState } from "~/shared/ui/empty-state";
import { ErrorState } from "~/shared/ui/error-state";
import { NativeSelect, NativeSelectOption } from "~/shared/ui/native-select";
import { PageLinks } from "~/shared/ui/page-links";
import {
  MOVEMENT_LIST_KINDS,
  NO_MOVEMENT_FILTERS,
  inventoryMovementsQuery,
  isInvertedPeriod,
  movementFiltersFromParams,
  movementsPath,
  paramsFromMovementFilters,
  type ListedMovement,
  type MovementFilters,
} from "../api";
import { authorName, formatQuantity, formatSignedQuantity, historyKindLabels } from "../labels";
import { inventoryMessages } from "../messages";
import { ItemFilter } from "./item-filter";

const { movements: text, list: listText, notAvailableName } = inventoryMessages;

const columns: DataTableColumn<ListedMovement>[] = [
  {
    id: "when",
    header: text.columns.when,
    className: "whitespace-nowrap tabular-nums",
    cell: (entry) => formatDateTime(entry.created_at),
  },
  {
    id: "item",
    header: text.columns.item,
    className: "min-w-40 whitespace-normal",
    cell: (entry) => (
      <Link
        to={`/admin/almoxarifado/${entry.item.id}`}
        className="flex min-h-11 items-center font-bold wrap-anywhere text-foreground"
      >
        {entry.item.name}
      </Link>
    ),
  },
  { id: "type", header: text.columns.type, cell: (entry) => historyKindLabels[entry.kind] },
  {
    id: "quantity",
    header: text.columns.quantity,
    className: "font-bold whitespace-nowrap tabular-nums",
    cell: (entry) => formatSignedQuantity(entry.quantity_delta ?? 0, entry.item.unit),
  },
  {
    id: "balance",
    header: text.columns.balanceAfter,
    className: "whitespace-nowrap tabular-nums",
    cell: (entry) =>
      typeof entry.balance_after === "number"
        ? formatQuantity(entry.balance_after, entry.item.unit)
        : notAvailableName,
  },
  {
    id: "note",
    header: text.columns.note,
    className: "min-w-32 wrap-anywhere whitespace-normal",
    cell: (entry) => entry.note ?? notAvailableName,
  },
  {
    id: "actor",
    header: text.columns.actor,
    className: "min-w-32 whitespace-normal",
    cell: (entry) => authorName(entry.actor),
  },
];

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
      <label htmlFor={id} className="text-sm font-bold">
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

  const filtered = paramsFromMovementFilters({ ...filters, page: 1 }).size > 0;

  const empty = (
    <EmptyState
      title={text.empty}
      action={
        filtered ? (
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => apply(NO_MOVEMENT_FILTERS)}
          >
            {listText.clearFilters}
          </Button>
        ) : undefined
      }
    />
  );

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <title>{`${text.title} — Painel PIBLS`}</title>
      <header className="flex flex-col gap-2">
        <Link
          to="/admin/almoxarifado"
          className="flex min-h-11 w-fit items-center gap-2 font-semibold text-foreground"
        >
          <ArrowLeftIcon aria-hidden="true" className="size-[18px]" />
          {inventoryMessages.detail.backToList}
        </Link>
        <h1 className="m-0 text-[28px] leading-tight font-extrabold tracking-tight">
          {text.title}
        </h1>
      </header>

      <section
        aria-label={text.caption}
        className="overflow-hidden rounded-[14px] border border-border bg-card"
      >
        <form
          role="search"
          onSubmit={(event) => event.preventDefault()}
          className="grid grid-cols-1 items-start gap-3 border-b border-border px-5 py-4 sm:grid-cols-2 lg:grid-cols-[repeat(3,1fr)]"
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
          <div className="flex min-w-0 flex-col gap-1">
            <label htmlFor="f-tipo-mov" className="text-sm font-bold">
              {text.type}
            </label>
            <NativeSelect
              id="f-tipo-mov"
              name="tipo"
              className="w-full"
              value={filters.kind ?? ""}
              onChange={(event) =>
                apply({
                  kind: MOVEMENT_LIST_KINDS.find((kind) => kind === event.target.value) ?? null,
                })
              }
            >
              <NativeSelectOption value="">{text.allTypes}</NativeSelectOption>
              {MOVEMENT_LIST_KINDS.map((kind) => (
                <NativeSelectOption key={kind} value={kind}>
                  {historyKindLabels[kind]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <ItemFilter itemId={filters.itemId} onSelect={(itemId) => apply({ itemId })} />
          <div className="flex min-w-0 flex-col gap-1">
            <label htmlFor="f-autor" className="text-sm font-bold">
              {text.actor}
            </label>
            <NativeSelect
              id="f-autor"
              name="autor"
              className="w-full"
              value={filters.actorId === null ? "" : String(filters.actorId)}
              onChange={(event) =>
                apply({ actorId: event.target.value === "" ? null : Number(event.target.value) })
              }
            >
              <NativeSelectOption value="">{text.allActors}</NativeSelectOption>
              {/* O autor do endereço continua escolhido enquanto a lista de autores não chega */}
              {filters.actorId !== null && !actors.some((actor) => actor.id === filters.actorId) ? (
                <NativeSelectOption value={String(filters.actorId)}>
                  {notAvailableName}
                </NativeSelectOption>
              ) : null}
              {actors.map((actor) => (
                <NativeSelectOption key={actor.id} value={String(actor.id)}>
                  {authorName(actor)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        </form>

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
              empty={empty}
              className="max-md:p-3"
            />
            {query.data ? (
              <PageLinks
                page={query.data.meta.page}
                lastPage={query.data.meta.last_page}
                total={query.data.meta.total}
                perPage={query.data.meta.per_page}
                hrefFor={(page) => movementsPath({ ...filters, page })}
              />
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
