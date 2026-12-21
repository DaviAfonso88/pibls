import { Link } from "react-router";
import { buttonClassName } from "./button-variants";

/* Só o painel usa: os textos ficam aqui, fora de `~/shared/messages` (orçamento de bundle, RNF-05). */
const text = {
  label: "Paginação",
  previous: "Anterior",
  next: "Próxima",
  page: (number: number): string => `Página ${number}`,
  showing: (from: number, to: number, total: number): string =>
    `Mostrando ${from}–${to} de ${total}`,
};

/** "Mostrando 1–25 de 42" mais os números de página, como links (a página mora na URL). */
export function PageLinks({
  page,
  lastPage,
  total,
  perPage,
  hrefFor,
  keepScroll = false,
}: {
  page: number;
  lastPage: number;
  total: number;
  perPage: number;
  hrefFor: (page: number) => string;
  /** A lista é só uma parte da tela: trocar de página não leva a rolagem de volta ao topo. */
  keepScroll?: boolean;
}) {
  if (lastPage <= 1) return null;

  const from = (page - 1) * perPage + 1;
  const to = Math.min(page * perPage, total);
  const first = Math.max(1, Math.min(page - 2, lastPage - 4));
  const pages = Array.from({ length: Math.min(5, lastPage) }, (_, index) => first + index);
  const pageClass = (active: boolean) =>
    buttonClassName({
      variant: active ? "default" : "outline",
      className: "min-h-11 min-w-11 justify-center px-3 font-semibold tabular-nums",
    });
  const disabledClass = `${pageClass(false)} pointer-events-none opacity-50`;

  return (
    <nav
      aria-label={text.label}
      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
    >
      <span className="text-sm text-muted-foreground tabular-nums">
        {text.showing(from, to, total)}
      </span>
      <span className="flex flex-wrap gap-1.5">
        {page > 1 ? (
          <Link
            to={hrefFor(page - 1)}
            preventScrollReset={keepScroll}
            className={pageClass(false)}
            rel="prev"
          >
            {text.previous}
          </Link>
        ) : (
          <span aria-disabled="true" className={disabledClass}>
            {text.previous}
          </span>
        )}
        {pages.map((number) => (
          <Link
            key={number}
            to={hrefFor(number)}
            preventScrollReset={keepScroll}
            aria-current={number === page ? "page" : undefined}
            aria-label={text.page(number)}
            className={pageClass(number === page)}
          >
            {number}
          </Link>
        ))}
        {page < lastPage ? (
          <Link
            to={hrefFor(page + 1)}
            preventScrollReset={keepScroll}
            className={pageClass(false)}
            rel="next"
          >
            {text.next}
          </Link>
        ) : (
          <span aria-disabled="true" className={disabledClass}>
            {text.next}
          </span>
        )}
      </span>
    </nav>
  );
}
