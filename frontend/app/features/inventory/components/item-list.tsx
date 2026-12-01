import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeftRightIcon, ChartColumnIcon, DownloadIcon, PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { toast } from "sonner";
import { saveBlob } from "~/shared/http/download";
import { isApiError } from "~/shared/http/errors";
import { messages } from "~/shared/messages";
import { Button } from "~/shared/ui/button";
import { buttonClassName } from "~/shared/ui/button-variants";
import { Checkbox } from "~/shared/ui/checkbox";
import { DataTable, type DataTableColumn } from "~/shared/ui/data-table";
import { EmptyState } from "~/shared/ui/empty-state";
import { ErrorState } from "~/shared/ui/error-state";
import { Input } from "~/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "~/shared/ui/native-select";
import { PageLinks } from "~/shared/ui/page-links";
import { Spinner } from "~/shared/ui/spinner";
import { StatusBadge } from "~/shared/ui/status-badge";
import {
  INVENTORY_STATUS_FILTERS,
  NO_FILTERS,
  downloadInventoryCsv,
  filtersFromParams,
  inventoryItemsQuery,
  inventoryListPath,
  movementsPath,
  paramsFromFilters,
  type InventoryFilters,
  type InventoryItemSummary,
} from "../api";
import {
  INVENTORY_CATEGORIES,
  INVENTORY_ITEM_KINDS,
  categoryLabels,
  formatQuantity,
  itemKindLabels,
} from "../labels";
import { inventoryMessages } from "../messages";
import { RestockBadge } from "./restock-badge";

const { list: text } = inventoryMessages;

const SEARCH_DELAY_MS = 300;

const columns: DataTableColumn<InventoryItemSummary>[] = [
  {
    id: "name",
    header: text.columns.name,
    className: "min-w-56 whitespace-normal",
    cell: (item) => (
      // Abaixo de `md`, o link cobre o cartão inteiro
      <Link
        to={`/admin/almoxarifado/${item.id}`}
        className="flex min-h-11 items-center font-bold wrap-anywhere text-foreground max-md:after:absolute max-md:after:inset-0"
      >
        {item.name}
      </Link>
    ),
  },
  {
    id: "category",
    header: text.columns.category,
    cell: (item) => categoryLabels[item.category],
  },
  {
    id: "quantity",
    header: text.columns.quantity,
    className: "whitespace-nowrap tabular-nums",
    cell: (item) => (
      <span className="flex flex-wrap items-center gap-2">
        {formatQuantity(item.quantity, item.unit)}
        {item.needs_restock ? <RestockBadge /> : null}
      </span>
    ),
  },
  {
    id: "location",
    header: text.columns.location,
    className: "min-w-40 whitespace-normal wrap-anywhere",
    cell: (item) => item.location ?? inventoryMessages.notAvailableName,
  },
  {
    id: "status",
    header: text.columns.status,
    cell: (item) => (
      <StatusBadge tone={item.is_active ? "success" : "neutral"}>
        {item.is_active ? text.active : inventoryMessages.badges.inactive}
      </StatusBadge>
    ),
  },
];

/** Um filtro de lista fixa: rótulo visível e a opção vazia que significa "sem filtro". */
function FilterSelect({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: readonly (readonly [value: string, label: string])[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      <NativeSelect
        id={id}
        name={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full"
      >
        {options.map(([optionValue, optionLabel]) => (
          <NativeSelectOption key={optionValue} value={optionValue}>
            {optionLabel}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

/**
 * A lista do almoxarifado (contracts/admin-screens.md §1). Os filtros e a página moram na URL, em pt-BR. A permissão de
 * ver é do guard da rota; `canWrite` só decide o que a tela oferece, e a API recusa de qualquer jeito (BR-076).
 */
export function ItemList({ canWrite }: { canWrite: boolean }) {
  const [params, setParams] = useSearchParams();
  const filters = filtersFromParams(params);
  const query = useQuery(inventoryItemsQuery(filters));

  const csv = useMutation({
    mutationFn: async () => {
      const file = await downloadInventoryCsv(filters);
      saveBlob(file.blob, file.filename ?? "almoxarifado.csv");
    },
    onSuccess: () => toast.success(inventoryMessages.exportDone),
    onError: (error) =>
      toast.error(isApiError(error) ? error.message : inventoryMessages.exportFailed),
  });

  const [term, setTerm] = useState(filters.search);
  // O endereço mudou por fora do campo (voltar do navegador, link): o campo acompanha
  const [seenSearch, setSeenSearch] = useState(filters.search);
  if (seenSearch !== filters.search) {
    setSeenSearch(filters.search);
    if (term.trim() !== filters.search) setTerm(filters.search);
  }

  /** Todo filtro novo volta à primeira página. */
  function apply(change: Partial<InventoryFilters>): void {
    setParams(paramsFromFilters({ ...filters, page: 1, ...change }), { replace: true });
  }

  // A busca vai para a URL um instante depois de a pessoa parar de digitar
  useEffect(() => {
    const search = term.trim();
    const current = filtersFromParams(params);
    if (search === current.search) return;

    const timer = setTimeout(() => {
      setParams(paramsFromFilters({ ...current, search, page: 1 }), { replace: true });
    }, SEARCH_DELAY_MS);

    return () => clearTimeout(timer);
  }, [term, params, setParams]);

  function clearFilters(): void {
    setTerm("");
    setParams(paramsFromFilters(NO_FILTERS), { replace: true });
  }

  const filtered = paramsFromFilters({ ...filters, page: 1 }).size > 0;
  const locations = query.data?.meta.locations ?? [];
  // O local do endereço continua escolhido mesmo antes de a lista de locais chegar
  const locationOptions =
    filters.location === "" || locations.includes(filters.location)
      ? locations
      : [filters.location, ...locations];

  const empty = filtered ? (
    <EmptyState
      title={text.emptyFiltered}
      action={
        <Button type="button" variant="outline" size="lg" onClick={clearFilters}>
          {text.clearFilters}
        </Button>
      }
    />
  ) : (
    <EmptyState
      title={text.empty}
      action={
        canWrite ? (
          <Link to="/admin/almoxarifado/novo" className={buttonClassName({ size: "lg" })}>
            {text.createFirst}
          </Link>
        ) : undefined
      }
    />
  );

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <title>{`${inventoryMessages.title} — Painel PIBLS`}</title>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[28px] leading-tight font-extrabold tracking-tight">
            {inventoryMessages.title}
          </h1>
          <p className="m-0 text-muted-foreground">{inventoryMessages.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/admin/almoxarifado/relatorio"
            className={buttonClassName({
              variant: "outline",
              size: "lg",
              className: "gap-2 px-4.5 font-bold",
            })}
          >
            <ChartColumnIcon aria-hidden="true" className="size-[18px]" />
            {inventoryMessages.consumptionLink}
          </Link>
          <Link
            to={movementsPath()}
            className={buttonClassName({
              variant: "outline",
              size: "lg",
              className: "gap-2 px-4.5 font-bold",
            })}
          >
            <ArrowLeftRightIcon aria-hidden="true" className="size-[18px]" />
            {inventoryMessages.movementsLink}
          </Link>
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={csv.isPending}
            onClick={() => csv.mutate()}
            className="gap-2 font-bold"
          >
            {csv.isPending ? (
              <Spinner aria-hidden="true" data-icon="inline-start" />
            ) : (
              <DownloadIcon aria-hidden="true" className="size-[18px]" />
            )}
            {inventoryMessages.exportList}
          </Button>
          {canWrite ? (
            <Link
              to="/admin/almoxarifado/novo"
              className={buttonClassName({ size: "lg", className: "gap-2 px-4.5 font-bold" })}
            >
              <PlusIcon aria-hidden="true" className="size-[18px]" />
              {inventoryMessages.newItem}
            </Link>
          ) : null}
        </div>
      </header>

      <section
        aria-label={text.caption}
        className="overflow-hidden rounded-[14px] border border-border bg-card"
      >
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            apply({ search: term.trim() });
          }}
          className="grid grid-cols-1 gap-3 border-b border-border px-5 py-4 sm:grid-cols-2 lg:grid-cols-[2fr_repeat(4,1fr)]"
        >
          <div className="flex min-w-0 flex-col gap-1 sm:col-span-2 lg:col-span-1">
            <label htmlFor="f-busca" className="text-sm font-bold">
              {text.search}
            </label>
            <Input
              id="f-busca"
              name="busca"
              type="search"
              value={term}
              maxLength={120}
              autoComplete="off"
              onChange={(event) => setTerm(event.target.value)}
            />
          </div>
          <FilterSelect
            id="f-categoria"
            label={text.category}
            value={filters.category ?? ""}
            options={[
              ["", text.allCategories],
              ...INVENTORY_CATEGORIES.map((value) => [value, categoryLabels[value]] as const),
            ]}
            onChange={(value) =>
              apply({ category: INVENTORY_CATEGORIES.find((c) => c === value) ?? null })
            }
          />
          <FilterSelect
            id="f-tipo"
            label={text.kind}
            value={filters.kind ?? ""}
            options={[
              ["", text.allKinds],
              ...INVENTORY_ITEM_KINDS.map((value) => [value, itemKindLabels[value]] as const),
            ]}
            onChange={(value) =>
              apply({ kind: INVENTORY_ITEM_KINDS.find((k) => k === value) ?? null })
            }
          />
          <FilterSelect
            id="f-local"
            label={text.location}
            value={filters.location}
            options={[
              ["", text.allLocations],
              ...locationOptions.map((value) => [value, value] as const),
            ]}
            onChange={(location) => apply({ location })}
          />
          <FilterSelect
            id="f-situacao"
            label={text.status}
            value={filters.status}
            options={INVENTORY_STATUS_FILTERS.map(
              (value) => [value, text.statusOptions[value]] as const,
            )}
            onChange={(value) =>
              apply({ status: INVENTORY_STATUS_FILTERS.find((s) => s === value) ?? "ativos" })
            }
          />
          <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5 font-semibold sm:col-span-2 lg:col-span-5">
            <Checkbox
              checked={filters.belowMinimum}
              onCheckedChange={(belowMinimum) => apply({ belowMinimum })}
            />
            {text.belowMinimum}
          </label>
        </form>

        {query.isError ? (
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
              getRowId={(item) => item.id}
              rowClassName={() => "max-md:relative"}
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
                hrefFor={(page) => inventoryListPath({ ...filters, page })}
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
