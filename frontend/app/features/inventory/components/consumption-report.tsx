import { useMutation, useQuery } from "@tanstack/react-query";
import { DownloadIcon, FileTextIcon } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { toast } from "sonner";
import { formatInteger } from "~/shared/format";
import { saveBlob } from "~/shared/http/download";
import { isApiError } from "~/shared/http/errors";
import { messages } from "~/shared/messages";
import { Button } from "~/shared/ui/button";
import { Checkbox } from "~/shared/ui/checkbox";
import { DataTable, type DataTableColumn } from "~/shared/ui/data-table";
import { EmptyState } from "~/shared/ui/empty-state";
import { ErrorState } from "~/shared/ui/error-state";
import { Spinner } from "~/shared/ui/spinner";
import {
  consumptionFiltersFromParams,
  consumptionQuery,
  downloadConsumptionCsv,
  itemPath,
  paramsFromConsumptionFilters,
  type ConsumptionFilters,
  type ConsumptionReport as Report,
  type ConsumptionRow,
} from "../api";
import { consumptionPdfName, renderConsumptionPdf } from "../consumption-pdf";
import {
  INVENTORY_CATEGORIES,
  INVENTORY_ITEM_KINDS,
  MONTHS,
  categoryLabels,
  describePeriod,
  formatQuantity,
  itemKindLabels,
  monthLabel,
  monthShortLabel,
  unitLabels,
} from "../labels";
import { inventoryMessages } from "../messages";
import { inventoryTable, itemLinkClass, panelClass } from "../table-style";
import { FilterBar, FilterSelect } from "./filter-bar";
import { InventoryHeader } from "./inventory-header";

const { consumption: text, list: listText } = inventoryMessages;

const numberColumn = "whitespace-nowrap tabular-nums";

/** Item, categoria, unidade, um mês por coluna (quando há mais de um) e o total. */
function columnsFor(months: readonly number[]): DataTableColumn<ConsumptionRow>[] {
  return [
    {
      id: "item",
      header: text.columns.item,
      className: "min-w-48 whitespace-normal",
      cell: ({ item }) => (
        <span className="flex flex-col">
          <Link to={itemPath(item.id)} className={itemLinkClass}>
            {item.name}
          </Link>
          {item.is_active ? null : (
            <span className="text-sm font-normal text-muted-foreground">
              {inventoryMessages.badges.inactive}
            </span>
          )}
        </span>
      ),
    },
    {
      id: "category",
      header: text.columns.category,
      className: "min-w-32 whitespace-normal",
      cell: ({ item }) => categoryLabels[item.category],
    },
    { id: "unit", header: text.columns.unit, cell: ({ item }) => unitLabels[item.unit] },
    ...(months.length > 1 ? months : []).map((month): DataTableColumn<ConsumptionRow> => ({
      id: `month-${month}`,
      header: monthShortLabel(month),
      align: "end",
      className: numberColumn,
      cell: (row) =>
        formatInteger(row.by_month.find((entry) => entry.month === month)?.quantity ?? 0),
    })),
    {
      id: "total",
      header: text.columns.total,
      align: "end",
      className: `${numberColumn} font-bold`,
      cell: (row) => formatInteger(row.total),
    },
  ];
}

/** O consumo de um item no celular: o total em destaque e, com mais de um mês, o de cada mês numa linha só. */
function CompactConsumption({ row }: { row: ConsumptionRow }) {
  const { item } = row;

  return (
    <div className="flex flex-col gap-1 text-[15px]">
      <div className="flex items-center justify-between gap-3">
        <Link to={itemPath(item.id)} className={itemLinkClass}>
          {item.name}
        </Link>
        <span className="font-bold whitespace-nowrap tabular-nums">
          {formatQuantity(row.total, item.unit)}
        </span>
      </div>
      {row.by_month.length > 1 ? (
        <p className="m-0 flex flex-wrap gap-x-4 tabular-nums">
          {row.by_month.map(({ month, quantity }) => (
            <span key={month}>
              <span className="text-muted-foreground">{monthShortLabel(month)}</span>{" "}
              {formatInteger(quantity)}
            </span>
          ))}
        </p>
      ) : null}
      <p className="m-0 text-sm text-muted-foreground">
        {categoryLabels[item.category]}
        {item.is_active ? null : ` · ${inventoryMessages.badges.inactive}`}
      </p>
    </div>
  );
}

/** Os filtros além do período, escritos, para o cabeçalho do PDF. */
function describeFilters({ category, kind }: ConsumptionFilters): string[] {
  return [
    ...(category === null ? [] : [`${listText.category}: ${categoryLabels[category]}`]),
    ...(kind === null ? [] : [`${listText.kind}: ${itemKindLabels[kind]}`]),
  ];
}

/**
 * O fechamento do almoxarifado: quanto se usou de cada item nos meses escolhidos (spec 002, US7; BR-101). O ano, os
 * meses e os filtros moram na URL, em pt-BR. É uma tela só de consulta.
 */
export function ConsumptionReport() {
  const [params, setParams] = useSearchParams();
  const filters = consumptionFiltersFromParams(params);
  const query = useQuery(consumptionQuery(filters));
  const report: Report | undefined = query.data;

  // Enquanto o período novo não chega, a tela mostra o anterior: o arquivo sairia diferente do pedido
  const nothingToExport =
    report === undefined || report.data.length === 0 || query.isPlaceholderData || query.isError;

  const csv = useMutation({
    mutationFn: async () => {
      const file = await downloadConsumptionCsv(filters);
      saveBlob(file.blob, file.filename ?? "consumo-almoxarifado.csv");
    },
    onSuccess: () => toast.success(inventoryMessages.exportDone),
    onError: (error) => toast.error(isApiError(error) ? error.message : text.csvFailed),
  });

  const pdf = useMutation({
    mutationFn: async (data: Report) => {
      const blob = await renderConsumptionPdf(data, {
        period: describePeriod(data.meta),
        filters: describeFilters(filters),
        now: new Date(),
      });
      saveBlob(blob, consumptionPdfName(data.meta));
    },
    onSuccess: () => toast.success(text.pdfDone),
    onError: () => toast.error(text.pdfFailed),
  });

  function apply(change: Partial<ConsumptionFilters>): void {
    setParams(
      (current) =>
        paramsFromConsumptionFilters({ ...consumptionFiltersFromParams(current), ...change }),
      { replace: true },
    );
  }

  const year = filters.year ?? report?.meta.year ?? null;
  const years = report?.meta.years ?? [];
  // O ano do endereço continua escolhido mesmo sem saída registrada nele
  const yearOptions =
    year === null || years.includes(year) ? years : [year, ...years].sort((a, b) => b - a);

  const active = paramsFromConsumptionFilters(filters).size;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <title>{`${text.title} — Painel PIBLS`}</title>
      <InventoryHeader
        title={text.title}
        subtitle={text.subtitle}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="font-bold"
              disabled={nothingToExport || csv.isPending}
              onClick={() => csv.mutate()}
            >
              {csv.isPending ? (
                <Spinner aria-hidden="true" />
              ) : (
                <DownloadIcon aria-hidden="true" className="size-[18px]" />
              )}
              {text.downloadCsv}
            </Button>
            <Button
              type="button"
              size="lg"
              className="font-bold"
              disabled={nothingToExport || pdf.isPending}
              onClick={() => {
                if (report) pdf.mutate(report);
              }}
            >
              {pdf.isPending ? (
                <Spinner aria-hidden="true" />
              ) : (
                <FileTextIcon aria-hidden="true" className="size-[18px]" />
              )}
              {text.downloadPdf}
            </Button>
          </>
        }
      />

      <section aria-label={text.caption} className={panelClass}>
        <FilterBar
          fieldsClassName="md:grid-cols-3"
          active={active}
          filtered={active > 0}
          onClear={() => setParams(new URLSearchParams(), { replace: true })}
          footer={
            filters.months.length > 0 ? (
              <Button
                type="button"
                variant="link"
                className="px-0 font-semibold"
                onClick={() => apply({ months: [] })}
              >
                {text.wholeYear}
              </Button>
            ) : undefined
          }
        >
          <FilterSelect
            id="f-ano"
            name="ano"
            label={text.year}
            value={year === null ? "" : String(year)}
            options={yearOptions.map((option) => [String(option), String(option)] as const)}
            onChange={(value) => apply({ year: Number(value) })}
          />
          <FilterSelect
            id="f-categoria"
            name="categoria"
            label={listText.category}
            value={filters.category ?? ""}
            options={[
              ["", listText.allCategories],
              ...INVENTORY_CATEGORIES.map((value) => [value, categoryLabels[value]] as const),
            ]}
            onChange={(value) =>
              apply({ category: INVENTORY_CATEGORIES.find((c) => c === value) ?? null })
            }
          />
          <FilterSelect
            id="f-tipo"
            name="tipo"
            label={listText.kind}
            value={filters.kind ?? ""}
            options={[
              ["", listText.allKinds],
              ...INVENTORY_ITEM_KINDS.map((value) => [value, itemKindLabels[value]] as const),
            ]}
            onChange={(value) =>
              apply({ kind: INVENTORY_ITEM_KINDS.find((k) => k === value) ?? null })
            }
          />

          <fieldset
            aria-describedby="f-meses-dica"
            className="m-0 min-w-0 border-0 p-0 md:col-span-full"
          >
            <legend className="p-0 text-sm font-semibold">{text.months}</legend>
            <p id="f-meses-dica" className="m-0 mb-2 text-sm text-muted-foreground">
              {text.monthsHint}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-6">
              {MONTHS.map((month) => (
                <label
                  key={month}
                  className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-border px-3 text-[15px] capitalize hover:bg-muted/60 has-data-checked:border-primary has-data-checked:bg-info has-data-checked:font-semibold"
                >
                  <Checkbox
                    name={`mes-${month}`}
                    checked={filters.months.includes(month)}
                    onCheckedChange={(checked) =>
                      apply({
                        months: checked
                          ? [...filters.months, month]
                          : filters.months.filter((value) => value !== month),
                      })
                    }
                  />
                  {monthLabel(month)}
                </label>
              ))}
            </div>
          </fieldset>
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
            {report ? (
              <div role="status" className="px-4 py-4 md:px-5">
                <h2 className="m-0 text-xl font-extrabold tracking-tight">
                  {text.heading(describePeriod(report.meta))}
                </h2>
                <p className="m-0 text-[15px] text-muted-foreground">
                  {text.summary(report.data.length, report.meta.withdrawals)}
                </p>
              </div>
            ) : null}
            <DataTable
              caption={text.caption}
              columns={columnsFor(report?.meta.months ?? [])}
              rows={report?.data ?? []}
              getRowId={(row) => row.item.id}
              isLoading={query.isPending}
              empty={<EmptyState title={text.empty} />}
              renderCompact={(row) => <CompactConsumption row={row} />}
              className={`${inventoryTable} border-t border-border`}
            />
            <p className="m-0 border-t border-border px-4 py-3 text-sm text-muted-foreground md:px-5">
              {text.rule}
            </p>
          </>
        )}
      </section>
      <p className="sr-only" aria-live="polite">
        {query.isFetching && !query.isPending ? messages.common.loading : ""}
      </p>
    </div>
  );
}
