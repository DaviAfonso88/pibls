import { CheckIcon, CircleCheckIcon, MessageCircleIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { digitsOnly, formatPhone, toE164 } from "~/shared/format";
import { messages } from "~/shared/messages";
import { usePublicSettings } from "~/shared/site/settings";
import { buttonClassName } from "~/shared/ui/button-variants";
import { PixCopy } from "~/shared/ui/pix-copy";
import { formatWhen } from "../../event-presentation";
import {
  displayPixKey,
  formatMoney,
  itemText,
  partyReminderText,
  whatsappToPhone,
} from "../../party";
import { partyMessages as party } from "../../party-messages";
import type { PublicEvent } from "../../public-api";
import { publicEventMessages as text } from "../../public-messages";
import type { RegistrationDone } from "./registration-form";

/**
 * Confirmação da confraternização (ADR-031), como no site da Juventude SALT: o número da inscrição, quem foi junto,
 * "Não esqueça: você vai levar" com o botão "Salvar no meu WhatsApp" (abre a conversa com o próprio número e a lista
 * pronta) e, para quem contribui por Pix, o valor e a chave das configurações. O Pix é só informativo: o site não registra
 * pagamento (RF-D05). Anunciada como `status`, com o foco no título.
 */
export default function PartySuccess({
  event,
  done,
}: {
  event: PublicEvent;
  done: RegistrationDone;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const { settings } = usePublicSettings();

  const { receipt } = done;
  const name = receipt.participant_name ?? done.participantName;
  const first = name.trim().split(/\s+/)[0] ?? "";
  const number = receipt.id ?? null;
  const numberText = number === null ? "" : ` (nº ${number})`;
  const result = receipt.party ?? null;
  const items = result?.items ?? [];
  const pixCents = result?.pix_cents ?? null;
  const companions = result?.companions ?? [];
  const familySize = result?.family_size ?? null;
  const when = formatWhen(event.starts_at, event.ends_at);

  const pixKey = settings?.pix?.pix_key ?? null;
  const beneficiary = settings?.pix?.beneficiary_name ?? null;
  const phone = done.phone ?? "";
  const reminderUrl =
    items.length > 0
      ? whatsappToPhone(
          phone,
          partyReminderText({
            from: "own",
            name,
            number,
            event: receipt.event_title ?? event.title,
            when,
            location: event.location,
            commitment: { items, pixCents, companions, familySize },
            pixKey: pixKey ? displayPixKey(pixKey) : null,
          }),
        )
      : null;

  const teamPhone = settings?.whatsapp ? toE164(settings.whatsapp.phone) : null;
  const teamUrl =
    teamPhone === null
      ? null
      : `https://wa.me/${teamPhone.slice(1)}?text=${encodeURIComponent(
          party.teamMessage(receipt.event_title ?? event.title, numberText, pixCents !== null),
        )}`;

  return (
    <div
      role="status"
      className="flex flex-col gap-6 rounded-2xl border border-border bg-card p-6 text-card-foreground"
    >
      <div className="flex items-start gap-3.5">
        <CircleCheckIcon
          aria-hidden="true"
          className="mt-0.5 size-9 flex-none text-success-foreground"
        />
        <div className="flex min-w-0 flex-col gap-1">
          <h2 ref={heading} tabIndex={-1} className="m-0 text-[26px] leading-tight">
            {text.successTitle}
          </h2>
          <p className="m-0 text-muted-foreground">
            {first !== "" ? `${party.successGreeting(first)} ` : ""}
            {number !== null ? (
              <>
                {party.successNumber} <strong className="text-foreground">nº {number}</strong>.
              </>
            ) : null}
          </p>
          {companions.length > 0 ? (
            <p className="m-0 text-muted-foreground">
              {party.successWithYou(companions.join(", "))}
            </p>
          ) : null}
          {familySize !== null ? (
            <p className="m-0 text-muted-foreground">{party.successFamily(familySize)}</p>
          ) : null}
        </div>
      </div>

      {items.length > 0 ? (
        <section
          aria-labelledby="levar-titulo"
          className="flex flex-col gap-4 rounded-xl bg-info p-4 sm:p-5"
        >
          <h3 id="levar-titulo" className="m-0 text-xl">
            {party.remember}
          </h3>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {items.map((item) => (
              <li
                key={item.name}
                className="flex items-start gap-3 rounded-lg border border-border-strong bg-background px-3.5 py-3 font-bold"
              >
                <CheckIcon
                  aria-hidden="true"
                  className="mt-0.5 size-[18px] flex-none text-primary"
                />
                <span className="min-w-0 break-words">{itemText(item)}</span>
              </li>
            ))}
          </ul>
          <p className="m-0 text-[15px] text-muted-foreground">
            {when} · {event.location}
          </p>
          {familySize !== null ? (
            <p className="m-0 font-semibold">{party.familyNotice(familySize)}</p>
          ) : null}
          {reminderUrl ? (
            <div className="flex flex-col gap-2">
              <a
                href={reminderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClassName({
                  variant: "whatsapp",
                  size: "lg",
                  className: "gap-2 self-start px-5 font-bold",
                })}
              >
                <MessageCircleIcon aria-hidden="true" className="size-5" />
                {party.saveOnWhatsapp}
                <span className="sr-only"> {messages.forms.opensInNewTab}</span>
              </a>
              <p className="m-0 text-[15px] text-muted-foreground">
                {party.saveOnWhatsappHint(formatPhone(phone))}
              </p>
            </div>
          ) : null}
        </section>
      ) : null}

      {pixCents !== null ? (
        <section aria-labelledby="pix-titulo" className="flex flex-col gap-4">
          <dl className="m-0 rounded-xl bg-muted p-4">
            <dt className="text-sm text-muted-foreground">{party.contributionValue}</dt>
            <dd className="m-0 text-2xl font-extrabold tabular-nums">{formatMoney(pixCents)}</dd>
          </dl>
          <h3 id="pix-titulo" className="m-0 text-lg">
            {party.pixTitle}
          </h3>
          {pixKey ? (
            <PixCopy
              value={digitsOnly(pixKey).length === 14 ? digitsOnly(pixKey) : pixKey}
              display={displayPixKey(pixKey)}
              caption={party.keyCaption}
              copyLabel={party.copyKey}
              copiedLabel={party.keyCopied}
              hint={party.keyHint}
              copiedHint={party.keyCopiedHint}
              failedHint={party.keyFailedHint}
            />
          ) : null}
          {beneficiary ? (
            <p className="m-0 text-[15px] text-muted-foreground">
              {party.beneficiary(beneficiary)}
            </p>
          ) : null}
          <p className="m-0 text-[15px] text-muted-foreground">{party.pixAfter}</p>
        </section>
      ) : items.length === 0 ? (
        <p className="m-0 text-muted-foreground">{party.nextSteps}</p>
      ) : null}

      {event.asks_email ? <p className="m-0 text-[15px]">{text.successEmail}</p> : null}

      <div className="flex flex-wrap gap-3">
        {teamUrl ? (
          <a
            href={teamUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClassName({
              variant: reminderUrl ? "outline" : "whatsapp",
              size: "lg",
              className: "px-5 font-bold",
            })}
          >
            {reminderUrl ? party.talkToTeam : party.talkOnWhatsapp}
            <span className="sr-only"> {messages.forms.opensInNewTab}</span>
          </a>
        ) : null}
        <Link
          to="/eventos"
          className={buttonClassName({
            variant: "outline",
            size: "lg",
            className: "px-5 font-bold",
          })}
        >
          {text.seeOthers}
        </Link>
      </div>
    </div>
  );
}
