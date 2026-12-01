import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeftIcon, DownloadIcon, FileTextIcon } from "lucide-react";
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
import { NativeSelect, NativeSelectOption } from "~/shared/ui/native-select";
import { Spinner } from "~/shared/ui/spinner";
import {
  consumptionFiltersFromParams,
  consumptionQuery,
  downloadConsumptionCsv,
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
  itemKindLabels,
  monthLabel,
  monthShortLabel,
  unitLabels,
} from "../labels";
import { inventoryMessages } from "../messages";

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
          <Link
            to={`/admin/almoxarifado/${item.id}`}
            className="flex min-h-11 items-center font-bold wrap-anywhere text-foreground"
          >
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

  const filtered = paramsFromConsumptionFilters(filters).size > 0;

  const empty = (
    <EmptyState
      title={text.empty}
      action={
        filtered ? (
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={() => setParams(new URLSearchParams(), { replace: true })}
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
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="m-0 text-[28px] leading-tight font-extrabold tracking-tight">
              {text.title}
            </h1>
            <p className="m-0 text-muted-foreground">{text.subtitle}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="lg"
              className="gap-2 font-bold"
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
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="gap-2 font-bold"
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
          </div>
        </div>
      </header>

      <section
        aria-label={text.caption}
        className="overflow-hidden rounded-[14px] border border-border bg-card"
      >
        <form
          role="search"
          onSubmit={(event) => event.preventDefault()}
          className="grid grid-cols-1 items-start gap-3 border-b border-border px-5 py-4 sm:grid-cols-3"
        >
          <div className="flex min-w-0 flex-col gap-1">
            <label htmlFor="f-ano" className="text-sm font-bold">
              {text.year}
            </label>
            <NativeSelect
              id="f-ano"
              name="ano"
              className="w-full"
              value={year === null ? "" : String(year)}
              onChange={(event) => apply({ year: Number(event.target.value) })}
            >
              {yearOptions.map((option) => (
                <NativeSelectOption key={option} value={String(option)}>
                  {option}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <label htmlFor="f-categoria" className="text-sm font-bold">
              {listText.category}
            </label>
            <NativeSelect
              id="f-categoria"
              name="categoria"
              className="w-full"
              value={filters.category ?? ""}
              onChange={(event) =>
                apply({
                  category:
                    INVENTORY_CATEGORIES.find((value) => value === event.target.value) ?? null,
                })
              }
            >
              <NativeSelectOption value="">{listText.allCategories}</NativeSelectOption>
              {INVENTORY_CATEGORIES.map((value) => (
                <NativeSelectOption key={value} value={value}>
                  {categoryLabels[value]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <label htmlFor="f-tipo" className="text-sm font-bold">
              {listText.kind}
            </label>
            <NativeSelect
              id="f-tipo"
              name="tipo"
              className="w-full"
              value={filters.kind ?? ""}
              onChange={(event) =>
                apply({
                  kind: INVENTORY_ITEM_KINDS.find((value) => value === event.target.value) ?? null,
                })
              }
            >
              <NativeSelectOption value="">{listText.allKinds}</NativeSelectOption>
              {INVENTORY_ITEM_KINDS.map((value) => (
                <NativeSelectOption key={value} value={value}>
                  {itemKindLabels[value]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>

          <fieldset
            aria-describedby="f-meses-dica"
            className="m-0 min-w-0 border-0 p-0 sm:col-span-3"
          >
            <legend className="mb-1 p-0 text-sm font-bold">{text.months}</legend>
            <p id="f-meses-dica" className="m-0 text-sm text-muted-foreground">
              {text.monthsHint}
            </p>
            <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-4 lg:grid-cols-6">
              {MONTHS.map((month) => (
                <label
                  key={month}
                  className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5 capitalize"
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
            {filters.months.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="mt-2"
                onClick={() => apply({ months: [] })}
              >
                {text.wholeYear}
              </Button>
            ) : null}
          </fieldset>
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
            {report ? (
              <div role="status" className="px-5 pt-4">
                <h2 className="m-0 text-xl font-extrabold">
                  {text.heading(describePeriod(report.meta))}
                </h2>
                <p className="m-0 text-muted-foreground">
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
              empty={empty}
              className="p-3 md:px-0"
            />
            <p className="m-0 px-5 pb-4 text-sm text-muted-foreground">{text.rule}</p>
          </>
        )}
      </section>
      <p className="sr-only" aria-live="polite">
        {query.isFetching && !query.isPending ? messages.common.loading : ""}
      </p>
    </div>
  );
}
