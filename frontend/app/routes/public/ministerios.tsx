import { ChevronRightIcon } from "lucide-react";
import { Link } from "react-router";
import { photos } from "~/content/photos";
import { useMinistries } from "~/features/ministries/api";
import { MinistryList } from "~/features/ministries/components/ministry-list";
import { ministriesMessages as text } from "~/features/ministries/messages";
import { PhotoHero, solidOnDark } from "~/shared/layout/photo-hero";
import { messages } from "~/shared/messages";
import { pageMeta } from "~/shared/seo/meta";
import { EmptyState } from "~/shared/ui/empty-state";
import { ErrorState } from "~/shared/ui/error-state";
import { LoadingBlock } from "~/shared/ui/loading-block";

export function meta() {
  return pageMeta({
    title: "Ministérios",
    description:
      "Conheça os ministérios da Primeira Igreja Batista em Lagoa Santa, o que cada um faz e como falar com a liderança.",
    path: "/ministerios",
  });
}

/**
 * Ministérios (design: Ministerios, redesenhado a pedido do responsável no estilo de Quem somos): abertura com a foto e
 * quantos ministérios estão em atividade, os cartões expansíveis e o convite para servir. O número só aparece depois que o
 * catálogo carrega; o espaço dele já está reservado.
 */
export default function Ministerios() {
  const { items, isPending, isError, isFetching, refetch } = useMinistries();
  const ministries = items?.filter((item) => item.category === "MINISTERIO") ?? [];

  return (
    <>
      <PhotoHero
        title={messages.pages.ministriesTitle}
        intro={messages.pages.ministriesIntro}
        photo={photos.ministries}
        fact={ministries.length > 0 ? { value: ministries.length, label: text.countLabel } : null}
      />

      <section aria-labelledby="lista-ministerios" className="pt-10 pb-12 md:py-20">
        <div className="container flex flex-col gap-8">
          <h2
            id="lista-ministerios"
            className="m-0 text-[1.75rem] leading-tight tracking-tight md:text-4xl"
          >
            {text.listTitle}
          </h2>
          {isError ? (
            <ErrorState
              message={messages.errors.generic}
              onRetry={() => void refetch()}
              retrying={isFetching}
            />
          ) : isPending ? (
            <LoadingBlock
              count={6}
              className="grid md:grid-cols-2"
              itemClassName="h-16 rounded-xl"
            />
          ) : ministries.length === 0 ? (
            <EmptyState title="Nenhum ministério cadastrado ainda." />
          ) : (
            <MinistryList items={ministries} />
          )}
        </div>
      </section>

      <section aria-labelledby="servir" className="container pb-16 md:pb-24">
        <div className="rounded-xl bg-footer p-7 text-footer-foreground md:p-12">
          <div className="flex flex-col items-start gap-5 md:flex-row md:items-center md:justify-between md:gap-10">
            <div className="flex max-w-xl flex-col gap-3">
              <h2
                id="servir"
                className="m-0 text-[1.75rem] leading-tight tracking-tight md:text-4xl"
              >
                {messages.pages.wantToServe}
              </h2>
              <p className="m-0 text-lg text-footer-text">{messages.pages.wantToServeText}</p>
            </div>
            <Link to="/contato" className={`${solidOnDark} flex-none`}>
              {messages.pages.talkToAMinistry}
              <ChevronRightIcon data-icon="inline-end" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
