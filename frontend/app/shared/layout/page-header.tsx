import type { ReactNode } from "react";

/**
 * Faixa de título das páginas internas sem foto (Como chegar, Grupos, Boletins…): o `h1`, uma frase de apoio e, se houver,
 * algo mais embaixo. Cada página tem um único `h1`, e é ele que recebe o foco ao navegar. É a mesma faixa escura das
 * aberturas com foto (`PhotoHero`). `narrow` estreita o conteúdo para 640 px, a largura dos formulários.
 */
export function PageHeader({
  title,
  intro,
  narrow = false,
  children,
}: {
  title: string;
  intro?: ReactNode;
  narrow?: boolean;
  children?: ReactNode;
}) {
  return (
    <section className="bg-footer py-10 text-footer-text md:py-16">
      <div className="container">
        <div className={`flex flex-col gap-3 ${narrow ? "mx-auto max-w-[40rem]" : ""}`}>
          <h1 className="m-0 text-[2.375rem] leading-[1.08] tracking-tight text-balance text-footer-foreground md:text-[3.25rem]">
            {title}
          </h1>
          {intro ? <p className="m-0 max-w-prose text-lg text-pretty md:text-xl">{intro}</p> : null}
          {children}
        </div>
      </div>
    </section>
  );
}
