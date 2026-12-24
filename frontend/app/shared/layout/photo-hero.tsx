import type { ReactNode } from "react";
import type { SitePhoto } from "~/content/photos";
import { buttonClassName } from "~/shared/ui/button-variants";
import { Photo } from "~/shared/ui/photo";

/**
 * Faixa dividida ao meio: o texto alinhado ao container do site e a foto até a borda da tela. No celular a foto ocupa a
 * largura toda, depois do texto. `overlay` fica por cima da foto (ex.: o botão de assistir). As cores vêm de `className`.
 */
export function SplitBand({
  photo,
  photoSide = "right",
  photoShape = "aspect-3/2",
  imgClassName,
  priority,
  overlay,
  className,
  contentClassName = "py-12 md:py-20",
  children,
}: {
  photo: SitePhoto;
  photoSide?: "left" | "right";
  /** Proporção da foto no celular; no desktop ela acompanha a altura do texto. */
  photoShape?: "aspect-3/2" | "aspect-2/1";
  /** Ajuste do recorte da foto (`object-[50%_35%]`). */
  imgClassName?: string;
  priority?: boolean;
  overlay?: ReactNode;
  className: string;
  contentClassName?: string;
  children: ReactNode;
}) {
  const left = photoSide === "left";

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <div className="container md:grid md:grid-cols-2">
        <div
          className={`flex min-w-0 flex-col items-start justify-center gap-5 ${contentClassName} ${left ? "md:col-start-2 md:pl-14" : "md:pr-14"}`}
        >
          {children}
        </div>
      </div>
      <div
        className={`relative ${photoShape} md:absolute md:inset-y-0 md:aspect-auto md:w-1/2 ${left ? "md:left-0" : "md:right-0"}`}
      >
        <Photo
          photo={photo}
          priority={priority}
          sizes="(min-width: 768px) 50vw, 100vw"
          className="absolute inset-0 aspect-auto rounded-none"
          imgClassName={imgClassName}
        />
        {overlay}
      </div>
    </div>
  );
}

/** Botão secundário sobre o azul-petróleo escuro: contorno claro, sem fundo. */
export const outlineOnDark = buttonClassName({
  variant: "outline",
  size: "lg",
  className:
    "border-footer-muted bg-transparent px-6 font-bold text-footer-foreground hover:bg-primary hover:text-primary-foreground",
});

/** Botão principal sobre o azul-petróleo escuro: claro, com a letra escura. */
export const solidOnDark = buttonClassName({
  variant: "outline",
  size: "lg",
  className: "border-transparent px-6 font-bold text-footer hover:bg-muted hover:text-footer",
});

/**
 * Abertura das páginas com foto (Início, Quem somos, Ministérios e as fichas): o `h1`, uma frase de apoio e, se houver,
 * algo mais embaixo (botões, atalhos). `fact` é um número e o que ele conta; `null` reserva o espaço dele, então um número
 * que chega depois (da API) não desloca a página. `large` é a abertura da Início.
 */
export function PhotoHero({
  title,
  intro,
  photo,
  imgClassName,
  fact,
  large = false,
  children,
}: {
  title: string;
  intro: ReactNode;
  photo: SitePhoto;
  imgClassName?: string;
  fact?: { value: ReactNode; label: string } | null;
  large?: boolean;
  children?: ReactNode;
}) {
  return (
    <section aria-labelledby="abertura">
      <SplitBand
        photo={photo}
        photoShape={large ? "aspect-3/2" : "aspect-2/1"}
        priority
        imgClassName={imgClassName}
        className="bg-footer text-footer-text"
        contentClassName={
          large ? "py-12 md:min-h-[36rem] md:py-20" : "py-10 md:min-h-[24rem] md:py-16"
        }
      >
        {/* `text-pretty`, e não o `balance` da base: equilibrar as linhas quebrava "bem-vindo" no hífen */}
        <h1
          id="abertura"
          className={`m-0 text-[2.375rem] leading-[1.08] tracking-tight text-pretty text-footer-foreground ${large ? "lg:text-5xl xl:text-6xl" : "lg:text-5xl xl:text-[3.25rem]"}`}
        >
          {title}
        </h1>
        <p className="m-0 max-w-prose text-lg text-pretty md:text-xl">{intro}</p>
        {fact !== undefined ? (
          <p className="m-0 flex min-h-12 items-center gap-3 text-lg font-bold text-footer-foreground">
            {fact ? (
              <>
                <span className="text-5xl leading-none font-extrabold tracking-tight tabular-nums">
                  {fact.value}
                </span>
                <span>{fact.label}</span>
              </>
            ) : null}
          </p>
        ) : null}
        {children}
      </SplitBand>
    </section>
  );
}
