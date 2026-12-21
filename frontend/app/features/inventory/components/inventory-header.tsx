import { ArrowLeftIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link, NavLink } from "react-router";
import { inventoryListPath, movementsPath } from "../api";
import { inventoryMessages } from "../messages";

const { sections } = inventoryMessages;

const SECTIONS = [
  { to: inventoryListPath(), label: sections.items },
  { to: movementsPath(), label: sections.movements },
  { to: "/admin/almoxarifado/relatorio", label: sections.consumption },
] as const;

/**
 * O topo das três telas do almoxarifado: título, as ações da tela e as abas (links, porque cada aba é um endereço). As
 * abas ficam sempre no mesmo lugar, então ninguém precisa voltar à lista para mudar de assunto.
 */
export function InventoryHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="m-0 text-[28px] leading-tight font-extrabold tracking-tight">{title}</h1>
          <p className="m-0 text-muted-foreground">{subtitle}</p>
        </div>
        {actions ? <div className="flex flex-wrap gap-2.5">{actions}</div> : null}
      </div>
      <nav aria-label={sections.label} className="overflow-x-auto border-b border-border-strong/60">
        <ul className="m-0 flex list-none gap-5 p-0 sm:gap-7">
          {SECTIONS.map(({ to, label }) => (
            <li key={to}>
              <NavLink
                to={to}
                end
                className="flex min-h-11 items-center border-b-3 border-transparent text-[15px] font-semibold whitespace-nowrap text-muted-foreground no-underline -outline-offset-3! hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-primary"
              >
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}

/** O caminho de volta das telas de dentro (o item e o formulário), que não têm as abas. */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="flex min-h-11 w-fit items-center gap-2 font-semibold text-muted-foreground no-underline hover:text-foreground hover:underline"
    >
      <ArrowLeftIcon aria-hidden="true" className="size-[18px]" />
      {children}
    </Link>
  );
}
