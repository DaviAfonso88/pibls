import { TriangleAlertIcon } from "lucide-react";
import { Link } from "react-router";
import { inventoryListPath } from "../api";
import { inventoryMessages } from "../messages";

/** O aviso de reposição do início do painel (BR-099): leva à lista já filtrada. Só aparece quando há o que repor. */
export function RestockCard({ total }: { total: number }) {
  return (
    <Link
      to={inventoryListPath({ belowMinimum: true })}
      className="flex min-w-0 flex-col justify-between gap-2 rounded-[14px] border border-border bg-warning p-5 text-warning-foreground no-underline hover:underline"
    >
      <span className="flex items-start gap-2 text-lg leading-snug font-extrabold">
        <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
        {inventoryMessages.restockCard(total)}
      </span>
      <span className="text-[15px] font-semibold">{inventoryMessages.restockCardAction}</span>
    </Link>
  );
}
