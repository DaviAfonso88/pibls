import { homeMessages } from "../messages";
import {
  ArrowUpRightIcon,
  CalendarIcon,
  CheckIcon,
  ChevronRightIcon,
  MapPinIcon,
  MessageCircleIcon,
  PlayCircleIcon,
  PlayIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { institution } from "~/content/institution";
import { photos } from "~/content/photos";
import { formatDate, formatIsoDate, formatScheduleTime } from "~/shared/format";
import { outlineOnDark, PhotoHero, solidOnDark, SplitBand } from "~/shared/layout/photo-hero";
import { messages } from "~/shared/messages";
import { safeHttpUrl, whatsappUrl } from "~/shared/site/links";
import { groupByDay, scheduleDetail, shortDay, type ScheduleItem } from "~/shared/site/schedule";
import type { PublicSettings } from "~/shared/site/settings";
import { buttonClassName } from "~/shared/ui/button-variants";
import { Photo } from "~/shared/ui/photo";
import { Skeleton } from "~/shared/ui/skeleton";
import type { HomeHighlights } from "../api";

const sectionTitle = "m-0 text-[1.75rem] leading-tight tracking-tight md:text-4xl";
// Uma coluna por dia: o quadro muda com as configurações, então a grade se ajusta à quantidade de dias
const scheduleGrid = "grid gap-10 grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))]";
const textLink =
  "inline-flex min-h-11 items-center gap-1.5 self-start font-bold text-primary underline-offset-4 hover:underline";

function ExternalAnchor({
  href,
  className,
  children,
}: {
  href: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
      <span className="sr-only"> {messages.forms.opensInNewTab}</span>
    </a>
  );
}

/** Um horário do quadro: a hora em destaque, a atividade e a modalidade. `day` só onde o dia não é o título do grupo. */
function ScheduleRow({ item, day }: { item: ScheduleItem; day?: string }) {
  return (
    <>
      <span className="flex w-20 flex-none flex-col text-[1.375rem] leading-tight font-extrabold text-primary tabular-nums">
        {day ? <span className="text-base font-bold text-foreground">{day}</span> : null}
        <span>{formatScheduleTime(item.time)}</span>
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="font-bold">{item.activity}</span>
        <span className="text-[15px] text-muted-foreground">{scheduleDetail(item)}</span>
      </span>
    </>
  );
}

/** Boas-vindas e as duas chamadas principais: planejar a visita e assistir ao vivo. */
export function HomeHero() {
  const since = new Date(institution.foundedOn).getUTCFullYear();

  return (
    <PhotoHero
      large
      title={homeMessages.homeTitle}
      intro={homeMessages.homeLead}
      photo={photos.welcome}
      imgClassName="object-[62%_40%]"
    >
      <div className="mt-2 flex w-full flex-wrap gap-3">
        <Link to="/como-chegar" className={`${solidOnDark} flex-1 sm:flex-none`}>
          <MapPinIcon data-icon="inline-start" aria-hidden="true" />
          {homeMessages.planVisit}
        </Link>
        <Link to="/#ao-vivo" className={`${outlineOnDark} flex-1 sm:flex-none`}>
          <PlayCircleIcon data-icon="inline-start" aria-hidden="true" />
          {homeMessages.watchLive}
        </Link>
      </div>
      <p className="m-0 text-[15px] text-footer-muted">{homeMessages.homeSince(since)}</p>
    </PhotoHero>
  );
}

/** Avisos da campanha (com chamada para `/contribua`) e da Ceia, só quando ativos. */
export function NoticesSection({ settings }: { settings: PublicSettings | undefined }) {
  const campaign = settings?.campaign_notice?.active ? settings.campaign_notice : null;
  const supper = settings?.lords_supper_notice?.active ? settings.lords_supper_notice : null;
  if (!campaign && !supper) return null;

  return (
    <section aria-labelledby="avisos" className="py-12 md:py-16">
      <div className="container flex flex-col gap-5">
        <h2 id="avisos" className={sectionTitle}>
          {homeMessages.notices}
        </h2>
        <div className="flex flex-wrap gap-4">
          {campaign ? (
            <article className="flex min-w-[min(100%,21rem)] flex-[2_1_21rem] flex-col gap-3 rounded-xl bg-footer p-6 text-footer-text md:p-8">
              <h3 className="m-0 text-2xl leading-tight text-footer-foreground">
                {campaign.title ?? homeMessages.campaign}
              </h3>
              {campaign.text ? <p className="m-0">{campaign.text}</p> : null}
              <Link
                to="/contribua"
                className={buttonClassName({
                  variant: "highlight",
                  size: "lg",
                  className: "mt-1 self-start px-5 font-bold",
                })}
              >
                {homeMessages.contributePix}
                <ChevronRightIcon data-icon="inline-end" aria-hidden="true" />
              </Link>
            </article>
          ) : null}
          {supper ? (
            <article className="flex min-w-[min(100%,16rem)] flex-1 flex-col gap-2.5 rounded-xl bg-info p-6 text-info-foreground md:p-8">
              <div className="flex items-center gap-2.5">
                <CalendarIcon aria-hidden="true" className="size-[22px] flex-none" />
                <h3 className="m-0 text-xl leading-tight">{homeMessages.lordsSupper}</h3>
              </div>
              {supper.text ? <p className="m-0">{supper.text}</p> : null}
            </article>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** Quadro de horários (âncora `#horarios`), vindo das configurações: uma coluna por dia da semana. */
export function ScheduleSection({
  schedule,
  isPending,
}: {
  schedule: PublicSettings["schedule"] | undefined;
  isPending: boolean;
}) {
  const days = groupByDay(schedule ?? []);

  return (
    <section id="horarios" aria-labelledby="horarios-titulo" className="bg-muted py-12 md:py-20">
      <div className="container flex flex-col gap-8 md:gap-10">
        <div className="flex flex-col gap-x-8 gap-y-3 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-col gap-2">
            <h2 id="horarios-titulo" className={sectionTitle}>
              {homeMessages.schedule}
            </h2>
            <p className="m-0 text-lg text-muted-foreground">{homeMessages.scheduleHint}</p>
          </div>
          <Link to="/grupos" className={textLink}>
            {homeMessages.seeGroups}
            <ChevronRightIcon aria-hidden="true" className="size-[18px]" />
          </Link>
        </div>

        {isPending ? (
          <div role="status" className={scheduleGrid}>
            <span className="sr-only">{messages.a11y.loadingContent}</span>
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} className="h-60" />
            ))}
          </div>
        ) : (
          <div className={scheduleGrid}>
            {days.map((day) => (
              <div key={day.label} className="border-t-2 border-primary pt-4">
                <h3 className="m-0 mb-1">{day.label}</h3>
                <ul className="m-0 list-none divide-y divide-info-border/40 p-0">
                  {day.items.map((item) => (
                    <li key={`${item.time}-${item.activity}`} className="flex gap-4 py-4">
                      <ScheduleRow item={item} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * Convite para a Ficha de Visitante, logo depois dos horários: quem vê quando vir descobre aqui como se apresentar. Sem
 * fundo próprio, entre a faixa dos horários e o banner escuro das transmissões. Só chama; o formulário é a página própria.
 */
export function VisitorSection() {
  return (
    <section aria-labelledby="visitante" className="py-12 md:py-24">
      <div className="container grid items-center gap-6 md:grid-cols-2 md:gap-16">
        <Photo
          photo={photos.visitor}
          sizes="(min-width: 1152px) 520px, (min-width: 768px) calc(50vw - 2.5rem), calc(100vw - 2rem)"
          className="aspect-3/2 rounded-xl"
        />
        <div className="flex flex-col items-start gap-5">
          <div className="flex flex-col gap-2">
            <h2 id="visitante" className={sectionTitle}>
              {homeMessages.visitorTitle}
            </h2>
            <p className="m-0 text-lg text-foreground/80">{homeMessages.visitorLead}</p>
          </div>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {homeMessages.visitorOptions.map((option) => (
              <li key={option} className="flex items-start gap-2.5 font-semibold">
                <CheckIcon aria-hidden="true" className="mt-[3px] size-5 flex-none text-primary" />
                {option}
              </li>
            ))}
          </ul>
          <Link
            to="/sou-visitante"
            className={buttonClassName({
              size: "lg",
              className: "w-full px-5 font-bold sm:w-auto",
            })}
          >
            {homeMessages.visitorCta}
            <ChevronRightIcon data-icon="inline-end" aria-hidden="true" />
          </Link>
          <p className="m-0 text-[15px] text-muted-foreground">{homeMessages.visitorPrivacy}</p>
        </div>
      </div>
    </section>
  );
}

/**
 * Convite para o pedido de oração, ao lado do atendimento. Só chama; o formulário é a página própria. É uma seção à parte
 * (com o próprio título) para quem navega por regiões.
 */
function PrayerCard() {
  return (
    <section
      aria-labelledby="pedido-oracao"
      className="flex flex-col items-start gap-5 border-t border-border py-12 md:border-t-0 md:border-l md:py-20 md:pl-14"
    >
      <div className="flex flex-col gap-2">
        <h2 id="pedido-oracao" className={sectionTitle}>
          {homeMessages.prayerTitle}
        </h2>
        <p className="m-0 text-lg text-foreground/80">{homeMessages.prayerHint}</p>
        <p className="m-0 text-[15px] text-muted-foreground">{homeMessages.prayerPrivacy}</p>
      </div>
      <Link
        to="/pedido-de-oracao"
        className={buttonClassName({
          size: "lg",
          className: "mt-auto w-full px-5 font-bold sm:w-auto",
        })}
      >
        {homeMessages.prayerCta}
        <ChevronRightIcon data-icon="inline-end" aria-hidden="true" />
      </Link>
    </section>
  );
}

/**
 * Transmissões no YouTube, atendimento pelo WhatsApp e pedido de oração (âncora `#ao-vivo`). O canal é o destaque: uma
 * faixa escura, com a foto do culto como link para a transmissão (ou o canal); embaixo, lado a lado em telas largas, o
 * WhatsApp e o pedido de oração. Sem nenhum link do YouTube, só os dois aparecem.
 */
export function LiveSection({ settings }: { settings: PublicSettings | undefined }) {
  const live = safeHttpUrl(settings?.youtube_links?.live_url);
  const channel = safeHttpUrl(settings?.youtube_links?.channel_url);
  const whatsapp = whatsappUrl(settings?.whatsapp);
  const watchUrl = live ?? channel;

  return (
    <section id="ao-vivo" aria-label={homeMessages.liveAndContact}>
      {watchUrl ? (
        <SplitBand
          photo={photos.worship}
          photoSide="left"
          imgClassName="object-[50%_40%]"
          className="bg-footer text-footer-text"
          contentClassName="py-12 md:min-h-[28rem] md:py-20"
          overlay={
            /* A foto também leva à transmissão; os botões ao lado já cobrem o teclado e o leitor de tela */
            <a
              href={watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              tabIndex={-1}
              aria-hidden="true"
              className="group absolute inset-0 flex items-center justify-center bg-footer/25 transition-colors hover:bg-footer/10"
            >
              <span className="flex size-18 items-center justify-center rounded-full bg-background text-footer transition-transform group-hover:scale-105">
                <PlayIcon className="ml-1 size-8 fill-current" />
              </span>
            </a>
          }
        >
          <h2 className={`${sectionTitle} text-footer-foreground`}>{homeMessages.watchServices}</h2>
          <p className="m-0 max-w-prose text-lg">{homeMessages.watchServicesHint}</p>
          <div className="mt-2 flex w-full flex-wrap gap-3">
            {live ? (
              <ExternalAnchor href={live} className={`${solidOnDark} flex-1 sm:flex-none`}>
                <PlayCircleIcon data-icon="inline-start" aria-hidden="true" />
                {homeMessages.live}
              </ExternalAnchor>
            ) : null}
            {channel ? (
              <ExternalAnchor href={channel} className={`${outlineOnDark} flex-1 sm:flex-none`}>
                {homeMessages.channel}
              </ExternalAnchor>
            ) : null}
          </div>
        </SplitBand>
      ) : null}

      <div className="container grid md:grid-cols-2">
        <article className="flex flex-col items-start gap-5 py-12 md:py-20 md:pr-14">
          <div className="flex flex-col gap-2">
            <h2 className={sectionTitle}>{homeMessages.talkToUs}</h2>
            <p className="m-0 text-lg text-foreground/80">{homeMessages.talkToUsHint}</p>
          </div>
          {whatsapp ? (
            <div className="mt-auto flex w-full flex-wrap items-center gap-x-6 gap-y-2">
              <ExternalAnchor
                href={whatsapp}
                className={buttonClassName({
                  variant: "whatsapp",
                  size: "lg",
                  className: "w-full px-5 font-bold sm:w-auto",
                })}
              >
                <MessageCircleIcon data-icon="inline-start" aria-hidden="true" />
                {messages.pages.callWhatsapp}
              </ExternalAnchor>
              <Link to="/contato" className={textLink}>
                {homeMessages.talkToUsForm}
              </Link>
            </div>
          ) : (
            <Link
              to="/contato"
              className={buttonClassName({
                variant: "outline",
                size: "lg",
                className: "mt-auto w-full px-5 font-bold sm:w-auto",
              })}
            >
              {messages.nav.contact}
            </Link>
          )}
        </article>
        <PrayerCard />
      </div>
    </section>
  );
}

/**
 * Juventude Salt, o ministério de jovens e adolescentes, que tem site próprio: a foto, o lema, os pilares, o Culto Salt do
 * quadro de horários (quando existir) e o link para o site, em nova aba. Fica entre o atendimento e os destaques.
 */
export function YouthSection({ schedule }: { schedule: PublicSettings["schedule"] | undefined }) {
  const meeting = schedule?.find((item) => /\bsalt\b/i.test(item.activity));
  const { name, url } = institution.youthSite;

  return (
    <section aria-labelledby="juventude">
      <SplitBand photo={photos.salt} className="bg-muted" imgClassName="object-[50%_60%]">
        <h2 id="juventude" className={sectionTitle} translate="no">
          {name}
        </h2>
        <p className="m-0 text-lg text-foreground/80">{homeMessages.youthLead}</p>
        <ul
          aria-label={homeMessages.youthPillarsLabel}
          className="m-0 flex list-none flex-wrap gap-y-1 divide-x divide-info-border p-0 font-bold text-primary"
        >
          {homeMessages.youthPillars.map((pillar) => (
            <li key={pillar} className="px-4 first:pl-0">
              {pillar}
            </li>
          ))}
        </ul>
        <blockquote className="m-0">
          <p className="m-0 italic">{homeMessages.youthVerse}</p>
          <cite className="text-[15px] text-muted-foreground not-italic">
            {homeMessages.youthVerseRef}
          </cite>
        </blockquote>
        {meeting ? (
          <div className="flex w-full items-end gap-4 border-t border-info-border/60 pt-5">
            <ScheduleRow item={meeting} day={shortDay(meeting.day)} />
          </div>
        ) : null}
        <ExternalAnchor
          href={url}
          className={buttonClassName({
            size: "lg",
            className: "mt-2 w-full px-5 font-bold sm:w-auto",
          })}
        >
          {homeMessages.youthCta}
          <ArrowUpRightIcon data-icon="inline-end" aria-hidden="true" />
        </ExternalAnchor>
      </SplitBand>
    </section>
  );
}

/** O primeiro Instagram com endereço válido, e o @ que sai dele (`instagram.com/pib_ls/` → `@pib_ls`), se der para saber. */
function instagramProfile(
  links: PublicSettings["social_links"],
): { url: string; handle: string | null } | null {
  const url = links
    .filter((link) => /instagram/i.test(link.network))
    .map((link) => safeHttpUrl(link.url))
    .find((candidate) => candidate !== null);
  if (!url) return null;

  const [name, ...rest] = new URL(url).pathname.split("/").filter(Boolean);
  return { url, handle: name && rest.length === 0 ? `@${name.replace(/^@/, "")}` : null };
}

/**
 * Convite para o Instagram da igreja, com o endereço das redes sociais (Configurações do painel): sem Instagram cadastrado,
 * a seção não aparece. Só leva ao perfil, em nova aba: mostrar as publicações aqui exigiria script e cookies de terceiro.
 */
export function InstagramSection({
  socialLinks,
}: {
  socialLinks: PublicSettings["social_links"] | undefined;
}) {
  const profile = instagramProfile(socialLinks ?? []);
  if (!profile) return null;

  return (
    <section aria-labelledby="instagram" className="pt-12 md:pt-20">
      <div className="container">
        <div className="flex flex-col items-start gap-6 border-b border-border pb-12 md:flex-row md:items-center md:justify-between md:gap-12 md:pb-16">
          <div className="flex min-w-0 flex-col gap-3">
            {profile.handle ? (
              <span className="font-bold break-words text-primary" translate="no">
                {profile.handle}
              </span>
            ) : null}
            <h2 id="instagram" className={sectionTitle}>
              {homeMessages.instagramTitle}
            </h2>
            <p className="m-0 max-w-prose text-muted-foreground">{homeMessages.instagramHint}</p>
          </div>
          <ExternalAnchor
            href={profile.url}
            className={buttonClassName({
              variant: "outline",
              size: "lg",
              className: "w-full flex-none px-5 font-bold md:w-auto",
            })}
          >
            {homeMessages.instagramCta}
            <ArrowUpRightIcon data-icon="inline-end" aria-hidden="true" />
          </ExternalAnchor>
        </div>
      </div>
    </section>
  );
}

function HighlightCard({
  to,
  meta,
  title,
  action,
}: {
  to: string;
  meta: string;
  title: string;
  action: string;
}) {
  return (
    <Link
      to={to}
      className="group flex min-w-0 flex-col gap-2 border-t-2 border-primary pt-5 text-foreground no-underline"
    >
      <span className="text-[15px] text-muted-foreground">{meta}</span>
      <span className="text-xl leading-snug font-extrabold break-words group-hover:text-primary md:text-2xl">
        {title}
      </span>
      <span className="inline-flex min-h-11 items-center gap-1 font-bold text-primary underline-offset-4 group-hover:underline">
        {action}
        <ChevronRightIcon aria-hidden="true" className="size-[18px]" />
      </span>
    </Link>
  );
}

/**
 * Destaques de `home.json` (design: Main, "Para ler nesta semana"): o último boletim, a última mensagem e, com a flag
 * ligada, o próximo evento. Fica no fim da página e sempre mostra o boletim e a mensagem: sem nenhum publicado, o cartão
 * leva à lista.
 */
export function HighlightsSection({
  highlights,
  eventsEnabled,
}: {
  highlights: HomeHighlights | undefined;
  eventsEnabled: boolean;
}) {
  const bulletin = highlights?.latest_bulletin ?? null;
  const post = highlights?.latest_posts[0] ?? null;
  const event = eventsEnabled ? (highlights?.upcoming_events[0] ?? null) : null;
  // Sem os destaques (carregando ou falha) a seção some; carregados e vazios, os cartões levam às listas
  if (highlights === undefined) return null;

  return (
    <section aria-labelledby="destaques" className="py-12 md:pt-16 md:pb-24">
      <div className="container flex flex-col gap-8">
        <h2 id="destaques" className={sectionTitle}>
          {homeMessages.highlights}
        </h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-10">
          {bulletin ? (
            <HighlightCard
              to="/boletins"
              meta={`${homeMessages.bulletinNumber(bulletin.edition_number)} · ${formatIsoDate(bulletin.reference_date)}`}
              title={bulletin.title}
              action={homeMessages.readBulletin}
            />
          ) : (
            <HighlightCard
              to="/boletins"
              meta={homeMessages.bulletinEmptyMeta}
              title={homeMessages.bulletinEmptyTitle}
              action={homeMessages.seeBulletins}
            />
          )}
          {post ? (
            <HighlightCard
              to={`/palavra-viva/${post.slug}`}
              meta={`${messages.nav.palavraViva} · ${formatDate(post.published_at)}`}
              title={post.title}
              action={homeMessages.readMessage}
            />
          ) : (
            <HighlightCard
              to="/palavra-viva"
              meta={homeMessages.messageEmptyMeta}
              title={homeMessages.messageEmptyTitle}
              action={homeMessages.seeMessages}
            />
          )}
          {event ? (
            <HighlightCard
              to={`/eventos/${event.slug}`}
              meta={`${homeMessages.nextEvent} · ${formatDate(event.starts_at)}`}
              title={event.title}
              action={homeMessages.seeAndRegister}
            />
          ) : null}
        </div>
      </div>
    </section>
  );
}
