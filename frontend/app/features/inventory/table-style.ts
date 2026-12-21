/**
 * O visual das tabelas do almoxarifado, por cima do `DataTable`: cabeçalho discreto sobre fundo claro, linhas com respiro
 * e a primeira e a última coluna alinhadas com o resto do cartão.
 */
export const inventoryTable =
  "[&_td]:h-13 [&_td]:px-3 [&_td]:py-1.5 [&_td]:text-[15px] [&_th]:h-11 [&_th]:bg-muted/60 [&_th]:px-3 [&_th]:text-[13px] [&_th]:font-bold [&_th]:text-muted-foreground [&_:is(td,th):first-child]:pl-5 [&_:is(td,th):last-child]:pr-5 [&[role=status]]:p-5";

/** O cartão branco que envolve os filtros, a tabela e a paginação. */
export const panelClass = "overflow-hidden rounded-[14px] border border-border bg-card";

/** O nome do item numa tabela: é o link para abri-lo. */
export const itemLinkClass =
  "flex min-h-11 items-center font-bold wrap-anywhere text-primary no-underline hover:text-primary-hover hover:underline";
