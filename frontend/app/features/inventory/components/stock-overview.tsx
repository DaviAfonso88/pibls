import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { Link } from "react-router";
import { formatInteger, toDateInput } from "~/shared/format";
import { cn } from "~/shared/lib/utils";
import { Skeleton } from "~/shared/ui/skeleton";
import {
  activeItemsCountQuery,
  inventoryListPath,
  inventorySummaryQuery,
  movementsCountQuery,
  movementsPath,
} from "../api";
import { inventoryMessages } from "../messages";

const { overview: text, notAvailableName } = inventoryMessages;

function Figure({
  to,
  label,
  action,
  query,
  attention = false,
}: {
  to: string;
  label: string;
  action: string;
  query: UseQueryResult<number>;
  /** O número pede ação: ganha a cor de aviso. */
  attention?: boolean;
}) {
  return (
    <Link
      to={to}
      className="flex min-w-0 items-center justify-between gap-x-4 px-4 py-3 text-foreground no-underline -outline-offset-3! hover:bg-muted/60 sm:flex-col sm:items-start sm:justify-start sm:px-5 sm:py-4"
    >
      <span className="text-[15px] font-semibold text-muted-foreground">{label}</span>
      {query.data !== undefined ? (
        <span
          className={cn(
            "text-2xl leading-tight font-extrabold tabular-nums sm:text-[32px]",
            attention && "rounded-lg bg-warning px-2 text-warning-foreground sm:-ml-2",
          )}
        >
          {formatInteger(query.data)}
        </span>
      ) : query.isError ? (
        <span className="text-2xl leading-tight font-extrabold sm:text-[32px]">
          <span aria-hidden="true">{notAvailableName}</span>
          <span className="sr-only">{text.unavailable}</span>
        </span>
      ) : (
        <Skeleton aria-hidden="true" className="h-8 w-14 sm:h-10" />
      )}
      <span className="text-[15px] font-semibold text-primary max-sm:sr-only">{action}</span>
    </Link>
  );
}

/**
 * Os três números do almoxarifado, no topo da lista: quantos itens existem, o que falta repor (BR-099) e o movimento do
 * mês. Cada um é o atalho para o que ele conta. Uma falha aqui só troca o número por um traço.
 */
export function StockOverview({ now = new Date() }: { now?: Date }) {
  const monthStart = `${toDateInput(now).slice(0, 7)}-01`;
  const activeItems = useQuery(activeItemsCountQuery());
  const restock = useQuery({
    ...inventorySummaryQuery(),
    select: (summary) => summary.below_minimum_count,
  });
  const movements = useQuery(movementsCountQuery(monthStart));

  return (
    <section
      aria-label={text.label}
      className="grid divide-y divide-border overflow-hidden rounded-[14px] border border-border bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0"
    >
      <Figure
        to={inventoryListPath()}
        label={text.activeItems}
        action={text.activeItemsAction}
        query={activeItems}
      />
      <Figure
        to={inventoryListPath({ belowMinimum: true })}
        label={text.restock}
        action={text.restockAction}
        query={restock}
        attention={(restock.data ?? 0) > 0}
      />
      <Figure
        to={movementsPath({ from: monthStart })}
        label={text.movements}
        action={text.movementsAction}
        query={movements}
      />
    </section>
  );
}
