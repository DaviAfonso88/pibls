import { useQuery } from "@tanstack/react-query";
import { ChevronLeftIcon, MessageCircleIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { formatInteger, formatPhone } from "~/shared/format";
import { isApiError } from "~/shared/http/errors";
import { cn } from "~/shared/lib/utils";
import { usePublicSettings } from "~/shared/site/settings";
import { buttonClassName } from "~/shared/ui/button-variants";
import { DataTable, type DataTableColumn } from "~/shared/ui/data-table";
import { EmptyState } from "~/shared/ui/empty-state";
import { ErrorState } from "~/shared/ui/error-state";
import { LoadingBlock } from "~/shared/ui/loading-block";
import { StatusBadge } from "~/shared/ui/status-badge";
import { adminEventQuery, type AdminEvent } from "../../admin-api";
import { formatWhen } from "../../event-presentation";
import {
  CATEGORY_LABELS,
  PARTY_CATEGORIES,
  displayPixKey,
  formatMoney,
  itemText,
  partyReminderText,
  whatsappToPhone,
  type PartyCommitment,
} from "../../party";
import { partyAdminMessages } from "../../party-admin-messages";
import {
  partyStockQuery,
  type PartyStock,
  type PartyStockRegistration,
} from "../../party-stock-api";
import { RestockDialog } from "./restock-dialog";

const text = partyAdminMessages.stock;

interface StockPerson {
  registrationId: number;
  name: string;
  phone: string | null;
  quantity: number;
  detail?: string | null;
}

function Figure({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-[14px] border border-border bg-card p-4">
      <dt className="text-sm font-bold text-muted-foreground">{label}</dt>
      <dd className="m-0 text-[28px] leading-tight font-extrabold tabular-nums">
        {formatInteger(value)}
      </dd>
      <dd className="m-0 text-sm text-muted-foreground">{hint}</dd>
    </div>
  );
}

function ReminderLink({ href, name }: { href: string | null; name: string }) {
  if (href === null) return <span className="text-sm text-muted-foreground">{text.noPhone}</span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={text.reminderLabel(name)}
      className={buttonClassName({
        variant: "outline",
        className: "min-h-11 gap-2 px-3.5 font-bold",
      })}
    >
      <MessageCircleIcon aria-hidden="true" className="size-[18px]" />
      {text.reminder}
    </a>
  );
}

function PeopleList({
  people,
  reminderFor,
}: {
  people: readonly StockPerson[];
  reminderFor: (registrationId: number) => string | null;
}) {
  return (
    <ul className="m-0 flex list-none flex-col divide-y divide-border p-0">
      {people.map((person) => (
        <li
          key={person.registrationId}
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 last:pb-0"
        >
          <div className="min-w-0">
            <p className="m-0 font-bold break-words">
              {person.name}
              {person.quantity > 1 ? (
                <span className="tabular-nums"> ({text.times(person.quantity)})</span>
              ) : null}
            </p>
            {person.phone || person.detail ? (
              <p className="m-0 text-sm text-muted-foreground tabular-nums">
                {[person.phone ? formatPhone(person.phone) : null, person.detail]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            ) : null}
          </div>
          <ReminderLink href={reminderFor(person.registrationId)} name={person.name} />
        </li>
      ))}
    </ul>
  );
}

/** Um item (ou as vagas de Pix): quanto resta, a barra do que já foi escolhido e quem escolheu. */
function StockCard({
  title,
  line,
  people,
  reminderFor,
  action,
}: {
  title: string;
  line: { quantity: number; used: number; remaining: number; excess: number };
  people: readonly StockPerson[];
  reminderFor: (registrationId: number) => string | null;
  action?: ReactNode;
}) {
  const { quantity, used, remaining, excess } = line;
  const percent = quantity ? Math.min(100, Math.round((used / quantity) * 100)) : used ? 100 : 0;

  return (
    <li className="flex flex-col gap-3 rounded-[14px] border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="m-0 text-base font-extrabold break-words">{title}</h3>
          <p className="m-0 text-sm text-muted-foreground tabular-nums">
            {text.chosenOf(used, quantity)}
          </p>
        </div>
        {excess > 0 ? (
          <StatusBadge tone="danger">{text.excess(excess)}</StatusBadge>
        ) : remaining > 0 ? (
          <StatusBadge tone="success">{text.left(remaining)}</StatusBadge>
        ) : (
          <StatusBadge tone="warning">{text.soldOut}</StatusBadge>
        )}
      </div>
      <div
        aria-hidden="true"
        className="h-2 overflow-hidden rounded-full bg-muted ring-1 ring-border ring-inset"
      >
        <div
          className={cn("h-full rounded-full", excess > 0 ? "bg-destructive" : "bg-primary")}
          style={{ width: `${percent}%` }}
        />
      </div>
      {action ? <div>{action}</div> : null}
      {people.length > 0 ? (
        <PeopleList people={people} reminderFor={reminderFor} />
      ) : (
        <p className="m-0 text-sm text-muted-foreground">{text.nobody}</p>
      )}
    </li>
  );
}

function commitmentOf(registration: PartyStockRegistration): PartyCommitment {
  return {
    items: registration.items,
    pixCents: registration.pix_cents ?? null,
    companions: [],
  };
}

function takesText(registration: PartyStockRegistration): string {
  return [
    registration.items.map(itemText).join(", "),
    registration.pix_cents != null
      ? text.pixContribution(formatMoney(registration.pix_cents))
      : null,
  ]
    .filter((part): part is string => part !== null && part !== "")
    .join(" + ");
}

function StockContent({
  event,
  stock,
  view,
}: {
  event: AdminEvent;
  stock: PartyStock;
  view: "itens" | "pessoas";
}) {
  const { settings } = usePublicSettings();
  const pixKey = settings?.pix?.pix_key ? displayPixKey(settings.pix.pix_key) : null;
  const when = formatWhen(event.starts_at, event.ends_at);
  const byId = new Map(
    stock.registrations.map((registration) => [registration.registration_id, registration]),
  );

  function reminderFor(registrationId: number): string | null {
    const registration = byId.get(registrationId);
    if (!registration) return null;
    return whatsappToPhone(
      registration.phone,
      partyReminderText({
        from: "team",
        name: registration.name,
        number: registration.registration_id,
        event: event.title,
        when,
        location: event.location,
        commitment: commitmentOf(registration),
        pixKey,
      }),
    );
  }

  const total = stock.items.reduce((sum, item) => sum + item.quantity, 0);
  const left = stock.items.reduce((sum, item) => sum + item.remaining, 0);
  const taken = stock.items.reduce((sum, item) => sum + item.used, 0);
  // Pix desligado só aparece se alguém já tinha escolhido
  const showPix = (stock.pix.enabled && stock.pix.slots > 0) || stock.pix.choices.length > 0;
  const chip = (selected: boolean) =>
    cn(
      "inline-flex min-h-11 items-center rounded-full border px-4 font-semibold",
      selected
        ? "border-primary bg-info text-info-foreground"
        : "border-border bg-card text-muted-foreground hover:bg-muted",
    );

  const columns: DataTableColumn<PartyStockRegistration>[] = [
    {
      id: "name",
      header: text.columns.name,
      className: "font-bold break-words",
      cell: (registration) => registration.name,
    },
    {
      id: "number",
      header: text.columns.number,
      className: "tabular-nums",
      cell: (registration) => registration.registration_id,
    },
    {
      id: "phone",
      header: text.columns.phone,
      className: "whitespace-nowrap tabular-nums",
      cell: (registration) => (registration.phone ? formatPhone(registration.phone) : "—"),
    },
    {
      id: "people",
      header: text.columns.people,
      align: "end",
      className: "tabular-nums",
      cell: (registration) => registration.people,
    },
    {
      id: "takes",
      header: text.columns.takes,
      className: "break-words",
      cell: (registration) =>
        takesText(registration) || (
          <span className="text-muted-foreground">{text.noContribution}</span>
        ),
    },
    {
      id: "whatsapp",
      header: text.columns.whatsapp,
      align: "end",
      cell: (registration) => (
        <ReminderLink href={reminderFor(registration.registration_id)} name={registration.name} />
      ),
    },
  ];

  const viewHref = (next: "itens" | "pessoas") =>
    `/admin/eventos/${event.id}/estoque${next === "pessoas" ? "?ver=pessoas" : ""}`;

  return (
    <>
      <dl
        className={cn("m-0 grid grid-cols-2 gap-3", showPix ? "lg:grid-cols-4" : "lg:grid-cols-3")}
      >
        <Figure label={text.itemsLeft} value={left} hint={text.itemsLeftHint(total)} />
        <Figure label={text.itemsChosen} value={taken} hint={text.itemsChosenHint} />
        {showPix ? (
          <Figure
            label={text.pixSlotsLeft}
            value={stock.pix.remaining}
            hint={text.pixSlotsLeftHint(stock.pix.slots)}
          />
        ) : null}
        <Figure
          label={text.people}
          value={stock.people.count}
          hint={text.peopleHint(stock.people.limit ?? null, stock.people.registrations)}
        />
      </dl>

      <nav aria-label={text.viewLabel} className="flex flex-wrap gap-2">
        <Link
          to={viewHref("itens")}
          aria-current={view === "itens" ? "page" : undefined}
          className={chip(view === "itens")}
        >
          {text.byItem}
        </Link>
        <Link
          to={viewHref("pessoas")}
          aria-current={view === "pessoas" ? "page" : undefined}
          className={chip(view === "pessoas")}
        >
          {text.byPerson}
        </Link>
      </nav>

      {view === "pessoas" ? (
        <DataTable
          caption={text.tableCaption(event.title)}
          columns={columns}
          rows={stock.registrations}
          getRowId={(registration) => registration.registration_id}
          empty={<EmptyState title={text.noRegistrations} description={text.noRegistrationsHint} />}
        />
      ) : (
        <div className="flex flex-col gap-8">
          {PARTY_CATEGORIES.map((category) => {
            const items = stock.items.filter((item) => item.category === category);
            if (items.length === 0) return null;
            return (
              <section key={category} aria-labelledby={`estoque-${category}`}>
                <h2 id={`estoque-${category}`} className="m-0 mb-3 text-lg font-extrabold">
                  {CATEGORY_LABELS[category].plural}
                </h2>
                <ul className="m-0 grid list-none items-start gap-3 p-0 xl:grid-cols-2">
                  {items.map((item) => (
                    <StockCard
                      key={item.id}
                      title={item.name}
                      line={item}
                      reminderFor={reminderFor}
                      people={item.choices.map((choice) => ({
                        registrationId: choice.registration_id,
                        name: choice.name,
                        phone: choice.phone ?? null,
                        quantity: choice.quantity,
                      }))}
                      action={
                        stock.can_manage ? (
                          <RestockDialog eventId={event.id} item={item} />
                        ) : undefined
                      }
                    />
                  ))}
                </ul>
              </section>
            );
          })}

          {stock.items.length === 0 ? (
            <EmptyState title={text.noItems} description={text.noItemsHint} />
          ) : null}

          {showPix ? (
            <section aria-labelledby="estoque-pix">
              <h2 id="estoque-pix" className="m-0 mb-3 text-lg font-extrabold">
                {text.pixSection}
              </h2>
              <ul className="m-0 grid list-none items-start gap-3 p-0 xl:grid-cols-2">
                <StockCard
                  title={text.pixCard}
                  line={{
                    quantity: stock.pix.slots,
                    used: stock.pix.used,
                    remaining: stock.pix.remaining,
                    excess: stock.pix.excess,
                  }}
                  reminderFor={reminderFor}
                  people={stock.pix.choices.map((choice) => ({
                    registrationId: choice.registration_id,
                    name: choice.name,
                    phone: choice.phone ?? null,
                    quantity: 1,
                    detail: choice.pix_cents != null ? formatMoney(choice.pix_cents) : null,
                  }))}
                />
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </>
  );
}

/**
 * Estoque da confraternização (`/admin/eventos/:id/estoque`; ADR-031), como no painel da Juventude SALT: quanto resta de
 * cada item, as vagas de Pix e as pessoas; "Por item" com quem escolheu e "Reabastecer"; "Por pessoa" com o que cada
 * inscrição leva e o lembrete pelo WhatsApp (abre a conversa com o texto pronto; o envio é manual).
 */
export function PartyStockPage({ eventId }: { eventId: number }) {
  const [params] = useSearchParams();
  const view = params.get("ver") === "pessoas" ? "pessoas" : "itens";
  const eventQuery = useQuery(adminEventQuery(eventId));
  const stockQuery = useQuery(partyStockQuery(eventId));
  const event = eventQuery.data;

  const back = (
    <Link
      to={`/admin/eventos/${eventId}`}
      className="inline-flex min-h-11 items-center gap-1.5 self-start font-semibold"
    >
      <ChevronLeftIcon aria-hidden="true" className="size-[18px] flex-none" />
      {event ? (
        <>
          <span className="sr-only">{text.back}: </span>
          {event.title}
        </>
      ) : (
        text.back
      )}
    </Link>
  );

  const failed = eventQuery.isError
    ? eventQuery.error
    : stockQuery.isError
      ? stockQuery.error
      : null;
  if (failed) {
    const missing = isApiError(failed) && failed.status === 404;
    return (
      <div className="mx-auto flex max-w-6xl flex-col gap-4">
        <title>{`${text.title} — Painel PIBLS`}</title>
        {back}
        <ErrorState
          message={missing ? text.notParty : text.loadError}
          onRetry={
            missing
              ? undefined
              : () => {
                  void eventQuery.refetch();
                  void stockQuery.refetch();
                }
          }
          retrying={eventQuery.isFetching || stockQuery.isFetching}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <title>{`${event ? text.pageTitle(event.title) : text.title} — Painel PIBLS`}</title>
      {back}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h1 className="m-0 text-[28px] leading-tight font-extrabold tracking-tight">
            {text.title}
          </h1>
          <p className="m-0 max-w-[60ch] text-[15px] text-muted-foreground">{text.intro}</p>
        </div>
        <Link
          to={`/admin/eventos/${eventId}/inscritos`}
          className={buttonClassName({ variant: "outline", size: "lg", className: "font-bold" })}
        >
          {text.backToRegistrations}
        </Link>
      </header>

      {event && stockQuery.data ? (
        <StockContent event={event} stock={stockQuery.data} view={view} />
      ) : (
        <LoadingBlock count={4} itemClassName="h-28" />
      )}
    </div>
  );
}
