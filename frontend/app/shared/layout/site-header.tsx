import { MenuIcon, MessageCircleIcon, PlayCircleIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink } from "react-router";
import { institution } from "~/content/institution";
import { messages } from "~/shared/messages";
import { BrandSymbol } from "~/shared/ui/brand-logo";
import type { NavItem } from "./nav";

const topLink =
  "inline-flex min-h-11 items-center gap-2 font-semibold text-footer-foreground underline-offset-4 hover:underline";

/**
 * Cabeçalho do site. Em cima, uma faixa escura com o canal do YouTube (quando houver) e o contato, que sai da tela ao
 * rolar; embaixo, a barra com o símbolo, a sigla e o menu, que fica fixa (`-top-11` é a altura da faixa). No desktop o menu
 * aparece inteiro na barra; no celular ele abre pelo botão "Menu", com todos os itens à vista. A página atual é destacada
 * (`aria-current="page"`, posto pelo NavLink). O nome por extenso fica só para leitores de tela.
 */
export function SiteHeader({
  items,
  youtubeUrl,
}: {
  items: readonly NavItem[];
  /** Canal do YouTube já validado (http/https); sem ele, o link não aparece. */
  youtubeUrl?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const ToggleIcon = open ? XIcon : MenuIcon;

  // Esc fecha o menu e devolve o foco ao botão
  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  return (
    <header data-site-header className="sticky -top-11 z-40 border-b border-border bg-background">
      <div className="bg-footer text-[15px] text-footer-text">
        <div className="container flex h-11 items-center justify-between gap-6 lg:justify-end">
          <span className="mr-auto hidden lg:block">{institution.affiliation}</span>
          {youtubeUrl ? (
            <a href={youtubeUrl} target="_blank" rel="noopener noreferrer" className={topLink}>
              <PlayCircleIcon aria-hidden="true" className="size-[18px]" />
              {messages.site.youtube}
              <span className="sr-only"> {messages.forms.opensInNewTab}</span>
            </a>
          ) : null}
          <Link to="/contato" className={topLink}>
            <MessageCircleIcon aria-hidden="true" className="size-[18px]" />
            {messages.site.contactLink}
          </Link>
        </div>
      </div>

      <div className="container flex h-[68px] items-center justify-between gap-4">
        <Link to="/" className="flex min-h-11 items-center gap-2.5 text-foreground no-underline">
          <BrandSymbol className="size-12" />
          {/* A cor do rodapé é o azul-petróleo escuro do texto do logotipo */}
          <span className="text-[22px] leading-none font-extrabold tracking-wide text-footer">
            {institution.shortName}
          </span>
          {/* O nome acessível precisa conter o texto visível (WCAG 2.5.3); por isso um complemento, e não um aria-label */}
          <span className="sr-only">
            , {institution.name}, {messages.site.homeLinkHint}
          </span>
        </Link>

        <nav aria-label={messages.a11y.mainNavigation}>
          <button
            ref={toggleRef}
            type="button"
            aria-expanded={open}
            aria-controls="menu-do-site"
            onClick={() => setOpen(!open)}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border-strong px-4 text-base font-bold hover:bg-muted lg:hidden"
          >
            <ToggleIcon aria-hidden="true" className="size-5" />
            {messages.a11y.menu}
          </button>
          <ul
            id="menu-do-site"
            className={`m-0 list-none p-0 max-lg:absolute max-lg:inset-x-0 max-lg:top-full max-lg:max-h-[calc(100dvh-7rem)] max-lg:overflow-y-auto max-lg:overscroll-contain max-lg:border-b max-lg:border-border max-lg:bg-background max-lg:px-4 max-lg:py-2 max-lg:shadow-lg lg:-mr-2 lg:flex xl:-mr-3 ${open ? "" : "max-lg:hidden"}`}
          >
            {items.map((item) => (
              <li
                key={item.id}
                className="max-lg:border-b max-lg:border-border max-lg:last:border-0"
              >
                <NavLink
                  to={item.to}
                  end={item.to === "/"}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    `flex min-h-12 items-center text-[17px] no-underline underline-offset-8 lg:min-h-11 lg:px-2 lg:text-[15px] lg:whitespace-nowrap xl:px-3 ${
                      isActive
                        ? "font-bold text-primary decoration-2 lg:underline"
                        : "font-semibold text-foreground hover:text-primary"
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
