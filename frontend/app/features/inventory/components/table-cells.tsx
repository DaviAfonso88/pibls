import type { ReactNode } from "react";
import { formatDate, formatTime } from "~/shared/format";
import { inventoryMessages } from "../messages";

/** Data e hora numa linha; a hora desce na tabela estreita ou, com `stacked`, sempre (tabela de muitas colunas). */
export function When({ value, stacked = false }: { value: string; stacked?: boolean }) {
  return (
    <>
      {formatDate(value)}{" "}
      <span className={stacked ? "block" : "@max-4xl:block"}>às {formatTime(value)}</span>
    </>
  );
}

/** Sem valor: discreto, para não competir com os números. */
export function Dash() {
  return (
    <span className="font-normal text-muted-foreground">{inventoryMessages.notAvailableName}</span>
  );
}

/** O dado de uma coluna que some na tabela estreita (`hideWhenNarrow`), embaixo de outra célula. */
export function NarrowOnly({ children }: { children: ReactNode }) {
  return <div className="pb-1 text-sm text-muted-foreground @4xl:hidden">{children}</div>;
}
