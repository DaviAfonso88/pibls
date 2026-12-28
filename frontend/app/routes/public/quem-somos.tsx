import { aboutMessages } from "~/features/content/messages";
import {
  ArrowRightIcon,
  BookOpenIcon,
  CalendarIcon,
  ChevronRightIcon,
  GlobeIcon,
  GraduationCapIcon,
  HeartHandshakeIcon,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router";
import {
  churchAge,
  creedUrl,
  formerPastors,
  howWeAre,
  lordsSupper,
  pastorWithTwoTerms,
  timeline,
  titularPastor,
  type Pillar,
} from "~/content/quem-somos";
import { photos, portraits } from "~/content/photos";
import { PastorPortrait } from "~/features/content/components/pastor-portrait";
import { PhotoHero, solidOnDark } from "~/shared/layout/photo-hero";
import { messages } from "~/shared/messages";
import { pageMeta } from "~/shared/seo/meta";
import { buttonClassName } from "~/shared/ui/button-variants";

export function meta() {
  return pageMeta({
    title: "Quem somos",
    description:
      "A história da Primeira Igreja Batista em Lagoa Santa, fundada em 1985 no bairro Promissão: linha do tempo, pastores e no que cremos.",
    path: "/quem-somos",
  });
}

const sectionTitle = "m-0 text-[1.75rem] leading-tight tracking-tight text-balance md:text-4xl";

const pillarIcons: Record<Pillar["key"], LucideIcon> = {
  biblia: BookOpenIcon,
  amor: HeartHandshakeIcon,
  missao: GlobeIcon,
};

/** Atalhos para as seções, na ordem da página; o `href` é o `id` do título de cada uma. */
const sections = [
  { id: "como-somos", label: aboutMessages.howWeAre },
  { id: "historia", label: aboutMessages.ourHistory },
  { id: "pastor", label: aboutMessages.titularPastor },
  { id: "cremos", label: aboutMessages.whatWeBelieve },
] as const;

/**
 * Quem somos (design: QuemSomos, redesenhado a pedido do responsável): abertura com a foto e os anos de fé, o jeito da
 * igreja em blocos, a linha do tempo, o pastor titular, os pastores que serviram e, lado a lado, a Declaração de Fé e o
 * convite para ser membro. O conteúdo vem de `~/content/quem-somos`.
 */
export default function QuemSomos() {
  // O número é calculado no navegador a cada visita; no HTML pré-renderizado vale o do dia do build
  const age = churchAge();
  const lastMilestone = timeline.length - 1;

  return (
    <>
      <PhotoHero
        title={aboutMessages.aboutTitle}
        intro={aboutMessages.aboutIntro}
        photo={photos.about}
        imgClassName="object-top"
        fact={{ value: age, label: aboutMessages.yearsOfFaith }}
      >
        <nav aria-label={aboutMessages.onThisPage} className="mt-1">
          <ul className="m-0 flex list-none flex-wrap gap-x-6 p-0">
            {sections.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="inline-flex min-h-11 items-center text-base font-semibold text-footer-foreground underline decoration-footer-muted underline-offset-4 hover:decoration-2"
                >
                  {section.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </PhotoHero>

      <section aria-labelledby="como-somos" className="pt-10 pb-12 md:py-20">
        <div className="container flex flex-col gap-8">
          <h2 id="como-somos" className={sectionTitle}>
            {aboutMessages.howWeAre}
          </h2>

          <p className="m-0 max-w-4xl text-4xl leading-[1.1] font-extrabold tracking-tight text-balance text-primary md:text-6xl">
            {howWeAre.highlight}
          </p>

          <ul className="m-0 mt-4 grid list-none gap-10 p-0 md:grid-cols-3">
            {howWeAre.pillars.map((pillar) => {
              const Icon = pillarIcons[pillar.key];
              return (
                <li key={pillar.key} className="flex flex-col gap-2 border-t-2 border-primary pt-5">
                  <h3 className="m-0 flex items-center gap-2.5">
                    <Icon aria-hidden="true" className="size-6 text-primary" />
                    {pillar.title}
                  </h3>
                  <p className="m-0 text-foreground/80">{pillar.text}</p>
                </li>
              );
            })}
          </ul>

          <div className="mt-4 grid gap-x-10 gap-y-2 rounded-xl bg-muted p-6 md:grid-cols-[1fr_2fr] md:p-8">
            <h3 className="m-0">{lordsSupper.title}</h3>
            <p className="m-0 text-foreground/80">{lordsSupper.text}</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="historia" className="bg-muted py-12 md:py-20">
        <div className="container grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] md:gap-16">
          <div className="flex flex-col items-start gap-4 md:sticky md:top-28 md:self-start">
            <h2 id="historia" className={sectionTitle}>
              {aboutMessages.ourHistory}
            </h2>
            <p className="m-0 text-lg text-pretty text-muted-foreground">
              {aboutMessages.historyIntro}
            </p>
            <Link
              to="/contribua"
              className={buttonClassName({ size: "lg", className: "mt-2 px-5 font-bold" })}
            >
              {aboutMessages.supportRebuild}
              <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
            </Link>
          </div>

          {/* A linha liga o ponto de cada marco ao do seguinte e termina no último, a reconstrução, em curso (ponto cheio) */}
          <ol className="m-0 list-none p-0">
            {timeline.map((milestone, index) => {
              const current = index === lastMilestone;
              return (
                <li
                  key={milestone.year}
                  className={`relative pl-10 ${current ? "" : "pb-10 before:absolute before:top-3 before:-bottom-3 before:left-[9px] before:w-0.5 before:bg-info-border"}`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute top-1 left-0 size-5 rounded-full border-4 border-primary ${current ? "bg-primary" : "bg-background"}`}
                  />
                  <span className="block text-2xl leading-tight font-extrabold tracking-tight text-primary tabular-nums">
                    {milestone.year}
                  </span>
                  <h3 className="mt-1 mb-1">{milestone.title}</h3>
                  <p className="m-0 text-foreground/80">{milestone.text}</p>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <section aria-labelledby="pastor" className="py-12 md:py-20">
        <div className="container flex flex-col gap-8">
          <h2 id="pastor" className={sectionTitle}>
            {aboutMessages.titularPastor}
          </h2>

          <article className="grid gap-8 md:grid-cols-[18rem_1fr] md:gap-16">
            <div className="flex flex-col items-start gap-5">
              <PastorPortrait portrait={portraits.pastor} name={titularPastor.name} />
              <div className="flex flex-col gap-2">
                <p className="m-0 text-2xl leading-tight font-extrabold tracking-tight text-balance md:text-[28px]">
                  {titularPastor.name}
                </p>
                {titularPastor.since ? (
                  <p className="m-0 flex items-start gap-2 text-foreground/80">
                    <CalendarIcon
                      aria-hidden="true"
                      className="mt-1 size-[18px] flex-none text-primary"
                    />
                    À frente da igreja desde {titularPastor.since}.
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex min-w-0 flex-col gap-10">
              <div className="flex max-w-prose flex-col gap-4">
                {titularPastor.biography.map((paragraph, index) => (
                  <p
                    key={paragraph}
                    className={
                      index === 0
                        ? "m-0 text-lg leading-relaxed md:text-xl"
                        : "m-0 leading-relaxed text-foreground/80"
                    }
                  >
                    {paragraph}
                  </p>
                ))}
              </div>

              <div className="flex flex-col gap-4">
                <h3 className="m-0 flex items-center gap-2 text-lg">
                  <GraduationCapIcon aria-hidden="true" className="size-5 flex-none text-primary" />
                  {aboutMessages.pastorEducation}
                </h3>
                <ul className="m-0 grid list-none gap-x-10 p-0 sm:grid-cols-2">
                  {titularPastor.education.map((item) => (
                    <li
                      key={item.title}
                      className="flex min-w-0 flex-col gap-0.5 border-t border-border py-3.5"
                    >
                      <span className="font-bold">{item.title}</span>
                      {item.institution ? (
                        <span className="text-[15px] break-words text-muted-foreground">
                          {item.institution}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </article>
        </div>
      </section>

      <section aria-labelledby="ex-pastores" className="pb-12 md:pb-20">
        <div className="container flex flex-col gap-6">
          <div className="flex max-w-2xl flex-col gap-2">
            <h2 id="ex-pastores" className="m-0 text-xl leading-tight tracking-tight md:text-2xl">
              {aboutMessages.formerPastors}
            </h2>
            <p className="m-0 text-muted-foreground">
              {aboutMessages.formerPastorsHint(pastorWithTwoTerms)}
            </p>
          </div>
          <ol className="m-0 grid list-none gap-x-10 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {formerPastors.map((name, index) => (
              <li
                key={name}
                className="flex min-h-14 items-center gap-4 border-t border-border py-3"
              >
                <span
                  aria-hidden="true"
                  className="w-6 flex-none text-xl leading-none font-extrabold text-primary tabular-nums"
                >
                  {index + 1}
                </span>
                <span className="min-w-0 font-semibold">Pr. {name}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="container grid gap-4 pb-16 md:grid-cols-2 md:pb-24">
        <section
          aria-labelledby="cremos"
          className="rounded-xl bg-footer p-7 text-footer-foreground md:p-10"
        >
          <div className="flex h-full flex-col items-start gap-4">
            <h2 id="cremos" className={sectionTitle}>
              {aboutMessages.whatWeBelieve}
            </h2>
            <p className="m-0 text-footer-text">{aboutMessages.creedText}</p>
            <a
              href={creedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`${solidOnDark} mt-auto`}
            >
              <BookOpenIcon data-icon="inline-start" aria-hidden="true" />
              {aboutMessages.readCreed}
              <span className="sr-only"> {messages.forms.opensInNewTab}</span>
            </a>
          </div>
        </section>

        <section
          aria-labelledby="ser-membro"
          className="flex flex-col items-start gap-4 rounded-xl bg-info p-7 text-info-foreground md:p-10"
        >
          <h2 id="ser-membro" className={sectionTitle}>
            {aboutMessages.memberTitle}
          </h2>
          <p className="m-0">{aboutMessages.memberHint}</p>
          <Link
            to="/quero-ser-membro"
            className={buttonClassName({ size: "lg", className: "mt-auto px-5 font-bold" })}
          >
            {aboutMessages.memberCta}
            <ChevronRightIcon data-icon="inline-end" aria-hidden="true" />
          </Link>
        </section>
      </div>
    </>
  );
}
