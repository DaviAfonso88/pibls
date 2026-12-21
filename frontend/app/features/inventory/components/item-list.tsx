import { useMutation, useQuery } from "@tanstack/react-query";
import { DownloadIcon, PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { toast } from "sonner";
import { formatInteger } from "~/shared/format";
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
  itemPath,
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
import { inventoryTable, itemLinkClass, panelClass } from "../table-style";
import { FilterBar, FilterSelect } from "./filter-bar";
import { InventoryHeader } from "./inventory-header";
import { RestockBadge } from "./restock-badge";
import { StockOverview } from "./stock-overview";
import { Dash, NarrowOnly } from "./table-cells";

const { list: text } = inventoryMessages;

const SEARCH_DELAY_MS = 300;

/** Uma situação só por item: inativo, a repor (BR-099) ou ativo. */
function ItemStatus({ item }: { item: InventoryItemSummary }) {
  if (!item.is_active) return <StatusBadge>{inventoryMessages.badges.inactive}</StatusBadge>;
  if (item.needs_restock) return <RestockBadge />;
  return <StatusBadge tone="success">{text.active}</StatusBadge>;
}

const columns: DataTableColumn<InventoryItemSummary>[] = [
  {
    id: "name",
    header: text.columns.name,
    className: "min-w-48 whitespace-normal",
    cell: (item) => (
      <>
        <Link to={itemPath(item.id)} className={itemLinkClass}>
          {item.name}
        </Link>
        <NarrowOnly>{categoryLabels[item.category]}</NarrowOnly>
      </>
    ),
  },
  {
    id: "category",
    header: text.columns.category,
    hideWhenNarrow: true,
    className: "min-w-32 whitespace-normal",
    cell: (item) => categoryLabels[item.category],
  },
  {
    id: "location",
    header: text.columns.location,
    className: "min-w-32 whitespace-normal wrap-anywhere",
    cell: (item) => item.location ?? <Dash />,
  },
  {
    id: "quantity",
    header: text.columns.quantity,
    align: "end",
    className: "font-bold whitespace-nowrap tabular-nums",
    cell: (item) => formatQuantity(item.quantity, item.unit),
  },
  {
    id: "minimum",
    header: text.columns.minimum,
    align: "end",
    className: "whitespace-nowrap text-muted-foreground tabular-nums",
    cell: (item) =>
      item.minimum_quantity == null ? <Dash /> : formatInteger(item.minimum_quantity),
  },
  {
    id: "status",
    header: text.columns.status,
    cell: (item) => <ItemStatus item={item} />,
  },
];

/** O mesmo item no celular, em duas linhas; o link cobre a linha inteira. */
function CompactItem({ item }: { item: InventoryItemSummary }) {
  return (
    <div className="flex flex-col gap-1 text-[15px]">
      <div className="flex items-start justify-between gap-3">
        <Link
          to={itemPath(item.id)}
          className="min-w-0 text-base font-bold wrap-anywhere text-primary no-underline after:absolute after:inset-0"
        >
          {item.name}
        </Link>
        <ItemStatus item={item} />
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 text-sm wrap-anywhere text-muted-foreground">
          {[categoryLabels[item.category], item.location].filter(Boolean).join(" · ")}
        </span>
        <span className="font-bold whitespace-nowrap tabular-nums">
          {formatQuantity(item.quantity, item.unit)}
        </span>
      </div>
    </div>
  );
}

/**
 * A lista do almoxarifado (contracts/admin-screens.md §1): o resumo em números, os filtros e a tabela. Os filtros e a página moram na URL, em pt-BR. A permissão de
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
  // A busca e "Só abaixo do mínimo" ficam sempre à vista: não contam entre os que recolhem no celular
  const collapsed = paramsFromFilters({
    ...filters,
    search: "",
    belowMinimum: false,
    page: 1,
  }).size;
  const locations = query.data?.meta.locations ?? [];
  // O local do endereço continua escolhido mesmo antes de a lista de locais chegar
  const locationOptions =
    filters.location === "" || locations.includes(filters.location)
      ? locations
      : [filters.location, ...locations];

  const empty = filtered ? (
    <EmptyState title={text.emptyFiltered} />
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
      <InventoryHeader
        title={inventoryMessages.title}
        subtitle={inventoryMessages.subtitle}
        actions={
          canWrite ? (
            <Link
              to="/admin/almoxarifado/novo"
              className={buttonClassName({ size: "lg", className: "font-bold" })}
            >
              <PlusIcon aria-hidden="true" className="size-[18px]" />
              {inventoryMessages.newItem}
            </Link>
          ) : undefined
        }
      />

      <StockOverview />

      <section aria-label={text.caption} className={panelClass}>
        <FilterBar
          fieldsClassName="md:grid-cols-4 xl:grid-cols-[1.6fr_repeat(4,1fr)]"
          active={collapsed}
          filtered={filtered}
          onClear={clearFilters}
          onSubmit={() => apply({ search: term.trim() })}
          search={
            <div className="flex min-w-0 flex-col gap-1 md:col-span-full xl:col-span-1">
              <label htmlFor="f-busca" className="text-sm font-semibold">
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
          }
          footer={
            <>
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px] font-semibold">
                <Checkbox
                  checked={filters.belowMinimum}
                  onCheckedChange={(belowMinimum) => apply({ belowMinimum })}
                />
                {text.belowMinimum}
              </label>
              <Button
                type="button"
                variant="outline"
                disabled={csv.isPending}
                onClick={() => csv.mutate()}
                className="order-last font-semibold sm:ml-auto"
              >
                {csv.isPending ? (
                  <Spinner aria-hidden="true" data-icon="inline-start" />
                ) : (
                  <DownloadIcon aria-hidden="true" className="size-[18px]" />
                )}
                {inventoryMessages.exportList}
              </Button>
            </>
          }
        >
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
        </FilterBar>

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
              renderCompact={(item) => <CompactItem item={item} />}
              isLoading={query.isPending}
              empty={empty}
              className={inventoryTable}
            />
            {query.data ? (
              <div className="border-t border-border empty:hidden">
                <PageLinks
                  page={query.data.meta.page}
                  lastPage={query.data.meta.last_page}
                  total={query.data.meta.total}
                  perPage={query.data.meta.per_page}
                  hrefFor={(page) => inventoryListPath({ ...filters, page })}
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
