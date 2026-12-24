import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { MinusIcon, PlusIcon, Trash2Icon, UsersIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { ApiError, isApiError } from "~/shared/http/errors";
import { applyApiErrors } from "~/shared/http/forms";
import { messages } from "~/shared/messages";
import { whatsappUrl } from "~/shared/site/links";
import { usePublicSettings } from "~/shared/site/settings";
import { Button } from "~/shared/ui/button";
import { buttonClassName } from "~/shared/ui/button-variants";
import { Checkbox } from "~/shared/ui/checkbox";
import { ConsentCheckbox } from "~/shared/ui/consent-checkbox";
import { FormField } from "~/shared/ui/form-field";
import { Honeypot } from "~/shared/ui/honeypot";
import { Input } from "~/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "~/shared/ui/native-select";
import { PhoneInput } from "~/shared/ui/phone-input";
import { Spinner } from "~/shared/ui/spinner";
import {
  AGE_BAND_LABELS,
  CATEGORY_LABELS,
  PARTY_CATEGORIES,
  PARTY_LIMITS,
  addCompanion,
  companionLimit,
  emptyPartyDraft,
  familyLimit,
  familySizeOf,
  fitToAvailability,
  formatMoney,
  nothingLeft,
  partyErrors,
  partyPayload,
  peopleCount,
  peopleFull,
  pixTotal,
  takesItems,
  type AgeBand,
  type CompanionDraft,
  type Contribution,
  type ParticipantType,
  type PartyDraft,
} from "../../party";
import { partyMessages as party } from "../../party-messages";
import {
  publicEventQuery,
  registerForEvent,
  type PublicEvent,
  type PublicParty,
} from "../../public-api";
import { publicEventMessages as text } from "../../public-messages";
import {
  buildRegistrationSchema,
  toRegistrationPayload,
  type RegistrationValues,
} from "../../registration-schema";
import { ChoiceCards, type Choice } from "./choice-cards";
import { GuardianFields } from "./guardian-fields";
import type { RegistrationDone } from "./registration-form";

const FIXED_FIELDS = [
  "participant_name",
  "phone",
  "email",
  "guardian_name",
  "guardian_phone",
  "guardian_consent",
  "consent",
] as const;

/** A confraternização sempre pede o nome e o telefone (ADR-031); o e-mail, se o evento pedir. */
function asked(event: PublicEvent) {
  return { asks_participant_name: true, asks_phone: true, asks_email: event.asks_email };
}

function Section({
  step,
  title,
  description,
  children,
}: {
  step: number;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-4 border-0 border-t border-border p-0 pt-7 first-of-type:border-t-0 first-of-type:pt-0">
      <legend className="mb-1 flex w-full items-center gap-3 p-0">
        <span
          aria-hidden="true"
          className="inline-flex size-7 flex-none items-center justify-center rounded-md bg-foreground text-[14px] font-bold text-background"
        >
          {step}
        </span>
        <span className="text-xl font-extrabold">{title}</span>
      </legend>
      {description ? <p className="m-0 text-[15px] text-muted-foreground">{description}</p> : null}
      {children}
    </fieldset>
  );
}

function Stepper({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const button = buttonClassName({ variant: "outline", size: "icon", className: "size-11" });
  return (
    <div role="group" aria-label={party.quantityOf(label)} className="flex items-center gap-2">
      <button
        type="button"
        className={button}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
        aria-label={party.decrease(label)}
      >
        <MinusIcon aria-hidden="true" className="size-4" />
      </button>
      <output aria-live="polite" className="w-8 text-center font-bold tabular-nums">
        {value}
      </output>
      <button
        type="button"
        className={button}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        aria-label={party.increase(label)}
      >
        <PlusIcon aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div
      role="status"
      className="flex flex-col gap-2 rounded-2xl border border-border-strong bg-muted p-6"
    >
      <h2 className="m-0 text-xl">{title}</h2>
      <p className="m-0 text-muted-foreground">{children}</p>
    </div>
  );
}

/** Coloca o foco no primeiro controle do campo marcado com `data-party-field`. */
function focusPartyField(key: string): void {
  const container = document.querySelector(`[data-party-field="${CSS.escape(key)}"]`);
  const target = container?.matches("input, select, button, textarea")
    ? container
    : container?.querySelector("input:not([disabled]), select, textarea, button");
  if (target instanceof HTMLElement) target.focus();
}

/** Os campos da escolha, na ordem da tela: o foco vai para o primeiro com erro. */
function errorOrder(errors: Record<string, string>, draft: PartyDraft): string[] {
  const order = [
    "age_band",
    "participant_type",
    "invited_by",
    "family_size",
    ...draft.companions.flatMap((_, index) => [
      `companions.${index}.name`,
      `companions.${index}.age_band`,
    ]),
    "companions",
    "observation",
    "contribution",
    "items",
  ];
  return order.filter((key) => key in errors);
}

/**
 * O formulário da confraternização (ADR-031), no lugar das perguntas do evento: seus dados (faixa etária, membro ou
 * convidado), acompanhantes ou família (ADR-032) e a contribuição (itens da lista com a quantidade, Pix, os dois ou "não consigo contribuir
 * agora"). A conferência local usa as frases do servidor (BR-103, BR-105); a falta de estoque (BR-104) só o servidor
 * sabe: a resposta diz o que faltou, a página recarrega o estoque e a escolha se ajusta ao que ainda existe.
 */
export default function PartyForm({
  event,
  onRegistered,
}: {
  event: PublicEvent;
  onRegistered: (done: RegistrationDone) => void;
}) {
  // A página só abre este formulário com o bloco `party` presente
  const info: PublicParty = event.party ?? {
    accepts_pix: false,
    pix_amount_cents: 0,
    pix_per_person: false,
    pix_slots: 0,
    pix_slots_left: 0,
    accepts_no_contribution: true,
    age_bands: [],
    asks_age_band: true,
    max_companions: 0,
    accepts_family: false,
    people_left: null,
    items: [],
  };
  const hasMinors = event.has_minors;
  const asks = useMemo(() => asked(event), [event]);
  const schema = useMemo(() => buildRegistrationSchema([], hasMinors, asks), [hasMinors, asks]);
  const form = useForm<RegistrationValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      participant_name: "",
      phone: "",
      email: "",
      guardian_name: "",
      guardian_phone: "",
      guardian_consent: false,
      answers: {},
      health_consent: false,
      consent: false,
      website: "",
    },
  });
  const {
    register,
    control,
    formState: { errors, isSubmitting },
  } = form;

  const [draft, setDraft] = useState<PartyDraft>(() => emptyPartyDraft(info));
  const [errorsOfParty, setErrorsOfParty] = useState<Record<string, string>>({});
  const [shortage, setShortage] = useState<string[]>([]);
  const [general, setGeneral] = useState<string | null>(null);
  const shortageNotice = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const { settings } = usePublicSettings();
  const whatsapp = whatsappUrl(settings?.whatsapp);

  // Quem envia está no fim do formulário: leva o aviso de falta para a tela
  useEffect(() => {
    if (shortage.length > 0) shortageNotice.current?.focus();
  }, [shortage]);

  function patch(next: Partial<PartyDraft>): void {
    setDraft((current) => ({ ...current, ...next }));
  }

  function setCompanion(uid: number, next: Partial<CompanionDraft>): void {
    setDraft((current) => ({
      ...current,
      companions: current.companions.map((companion) =>
        companion.uid === uid ? { ...companion, ...next } : companion,
      ),
    }));
  }

  function toggleItem(id: number, checked: boolean): void {
    setDraft((current) => {
      const items = Object.fromEntries(
        Object.entries(current.items).filter(([key]) => Number(key) !== id),
      );
      if (checked) items[id] = 1;
      return { ...current, items };
    });
  }

  async function send(values: RegistrationValues, checked: PartyDraft): Promise<void> {
    try {
      const receipt = await registerForEvent(event.slug, {
        ...toRegistrationPayload(values, [], hasMinors, asks),
        party: partyPayload(checked),
      });
      void queryClient.invalidateQueries({ queryKey: ["public", "events"] });
      onRegistered({
        receipt,
        participantName: values.participant_name.trim(),
        phone: values.phone,
      });
    } catch (error) {
      if (isApiError(error) && error.code === "PARTY_SHORTAGE") {
        // BR-104: outra inscrição levou o que faltou. Recarrega o estoque e ajusta a escolha
        const fresh = await queryClient
          .fetchQuery({ ...publicEventQuery(event.slug), staleTime: 0 })
          .catch(() => null);
        if (fresh?.party) setDraft((current) => fitToAvailability(current, fresh.party ?? info));
        setShortage(error.details.map((detail) => detail.message));
        return;
      }

      if (isApiError(error) && error.isValidation) {
        // Os erros da escolha (`party.*`) ficam com ela; o resto vai para os campos fixos
        const fromServer: Record<string, string> = {};
        for (const detail of error.details) {
          if (detail.field.startsWith("party."))
            fromServer[detail.field.slice(6)] ??= detail.message;
        }
        const others = error.details.filter((detail) => !detail.field.startsWith("party."));
        setErrorsOfParty(fromServer);
        if (others.length > 0) {
          const rest = new ApiError({
            status: error.status,
            code: error.code,
            message: error.message,
            details: others,
            traceId: error.traceId,
          });
          setGeneral(applyApiErrors(rest, form.setError, FIXED_FIELDS).general);
        } else {
          const first = errorOrder(fromServer, checked)[0];
          if (first) focusPartyField(first);
        }
        return;
      }

      setGeneral(applyApiErrors(error, form.setError, FIXED_FIELDS).general);
      if (isApiError(error) && ["EVENT_FULL", "REGISTRATION_CLOSED"].includes(error.code)) {
        void queryClient.invalidateQueries({ queryKey: ["public", "events"] });
      }
    }
  }

  const submit = form.handleSubmit(
    async (values) => {
      setGeneral(null);
      setShortage([]);
      const found = partyErrors(draft, info);
      setErrorsOfParty(found);
      const first = errorOrder(found, draft)[0];
      if (first) {
        focusPartyField(first);
        return;
      }
      await send(values, draft);
    },
    () => {
      // Os campos fixos têm erro (o React Hook Form já levou o foco até eles); a escolha mostra os dela também
      setErrorsOfParty(partyErrors(draft, info));
    },
  );

  if (peopleFull(info)) {
    return <Notice title={party.peopleFullTitle}>{party.peopleFullText}</Notice>;
  }
  if (nothingLeft(info)) {
    return <Notice title={party.nothingLeftTitle}>{party.nothingLeftText}</Notice>;
  }

  const people = peopleCount(draft);
  const spots = info.people_left ?? null;
  const maxCompanions = companionLimit(info);
  const takesCompanions = info.max_companions > 0;
  const hasPeopleStep = takesCompanions || info.accepts_family;
  const familyFits = familyLimit(info) >= PARTY_LIMITS.familyMin;
  const ageOptions: Choice<AgeBand>[] = info.age_bands.map((band) => ({
    value: band,
    label: AGE_BAND_LABELS[band],
  }));

  const pixFull = info.pix_slots_left <= 0;
  const pixValue = `${formatMoney(info.pix_amount_cents)}${info.pix_per_person ? party.perPerson : ""}`;
  const totalHint =
    info.pix_per_person && people > 1
      ? party.pixTotal(people, formatMoney(pixTotal(info, people)))
      : null;
  const contributionOptions: Choice<Contribution>[] = [
    { value: "ITENS", label: party.takeItems, hint: party.takeItemsHint },
    {
      value: "PIX",
      label: party.pixOption(pixValue),
      hint: pixFull ? party.slotsGone : (totalHint ?? party.pixSlots(info.pix_slots_left)),
      disabled: pixFull,
    },
  ];
  if (info.items.length > 0 && info.pix_slots > 0) {
    contributionOptions.push({
      value: "AMBOS",
      label: party.both,
      hint: pixFull ? party.bothSlotsGone : party.bothHint(pixValue),
      disabled: pixFull,
    });
  }

  const grouped = PARTY_CATEGORIES.map((category) => ({
    category,
    items: info.items.filter((item) => item.category === category),
  })).filter((group) => group.items.length > 0);

  return (
    <form
      noValidate
      aria-labelledby="inscricao"
      onSubmit={(submitEvent) => void submit(submitEvent)}
      className="flex flex-col gap-7 rounded-2xl border border-border p-6"
    >
      <h2 id="inscricao" className="m-0 text-[22px] leading-tight">
        {text.registration}
      </h2>

      {shortage.length > 0 ? (
        <div
          ref={shortageNotice}
          tabIndex={-1}
          role="alert"
          className="flex flex-col gap-1 rounded-xl border border-warning-foreground/30 bg-warning p-4 text-warning-foreground"
        >
          <p className="m-0 font-bold">{party.shortage(shortage.join(", "))}</p>
          <p className="m-0 text-[15px]">
            {spots !== null && spots < people ? party.shortageSpots(spots) : ""}
            {party.shortageHint}
          </p>
        </div>
      ) : null}

      <Section step={1} title={party.aboutYou}>
        <FormField
          id="participant_name"
          label={text.fullName}
          error={errors.participant_name?.message}
        >
          {(controlProps) => (
            <Input {...controlProps} autoComplete="name" {...register("participant_name")} />
          )}
        </FormField>
        <FormField id="phone" label={text.phone} error={errors.phone?.message}>
          {(controlProps) => <PhoneInput {...controlProps} {...register("phone")} />}
        </FormField>
        {event.asks_email ? (
          <FormField
            id="email"
            label={text.email}
            optionalLabel={text.optional}
            hint={text.emailHint}
            error={errors.email?.message}
          >
            {(controlProps) => (
              <Input {...controlProps} type="email" autoComplete="email" {...register("email")} />
            )}
          </FormField>
        ) : null}
        {info.asks_age_band ? (
          <ChoiceCards
            name="faixa"
            legend={party.ageBand}
            value={draft.age_band}
            onChange={(age_band) => patch({ age_band })}
            options={ageOptions}
            error={errorsOfParty.age_band}
            fieldKey="age_band"
          />
        ) : null}
        <ChoiceCards<ParticipantType>
          name="tipo"
          legend={party.youAre}
          value={draft.participant_type}
          onChange={(participant_type) => patch({ participant_type })}
          options={[
            { value: "MEMBRO", label: party.member },
            { value: "CONVIDADO", label: party.guest },
          ]}
          error={errorsOfParty.participant_type}
          fieldKey="participant_type"
        />
        {draft.participant_type === "CONVIDADO" ? (
          <div data-party-field="invited_by">
            <FormField id="invited_by" label={party.invitedBy} error={errorsOfParty.invited_by}>
              {(controlProps) => (
                <Input
                  {...controlProps}
                  autoComplete="off"
                  maxLength={100}
                  value={draft.invited_by}
                  onChange={(change) => patch({ invited_by: change.target.value })}
                />
              )}
            </FormField>
          </div>
        ) : null}
      </Section>

      {hasPeopleStep ? (
        <Section
          step={2}
          title={info.accepts_family ? party.whoGoes : party.companions}
          description={
            takesCompanions && !draft.family
              ? party.companionsIntro(info.max_companions, spots)
              : undefined
          }
        >
          {info.accepts_family ? (
            <ChoiceCards<"INDIVIDUAL" | "FAMILIA">
              name="inscricao-para"
              legend={party.registrationFor}
              value={draft.family ? "FAMILIA" : "INDIVIDUAL"}
              onChange={(kind) => patch({ family: kind === "FAMILIA" })}
              options={[
                {
                  value: "INDIVIDUAL",
                  label: party.individual,
                  hint: takesCompanions ? party.individualWithCompanions : party.individualHint,
                },
                {
                  value: "FAMILIA",
                  label: party.family,
                  hint: familyFits ? party.familyHint : party.familyFull,
                  disabled: !familyFits,
                },
              ]}
            />
          ) : null}
          {draft.family ? (
            <div data-party-field="family_size">
              <FormField
                id="family_size"
                label={party.familySize}
                hint={party.familySizeHint}
                error={errorsOfParty.family_size}
              >
                {(controlProps) => (
                  <Input
                    {...controlProps}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    maxLength={2}
                    className="max-w-32"
                    value={draft.family_size}
                    onChange={(change) =>
                      patch({ family_size: change.target.value.replace(/\D/g, "") })
                    }
                  />
                )}
              </FormField>
            </div>
          ) : null}
          {(draft.family ? [] : draft.companions).map((companion, index) => {
            const nameError = errorsOfParty[`companions.${index}.name`];
            const bandError = errorsOfParty[`companions.${index}.age_band`];
            return (
              <div
                key={companion.uid}
                role="group"
                aria-label={party.companion(index + 1)}
                className="flex flex-col gap-4 rounded-xl bg-muted p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="m-0 font-bold">{party.companion(index + 1)}</p>
                  <Button
                    type="button"
                    variant="ghost"
                    className="min-h-11 text-destructive hover:text-destructive"
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        companions: current.companions.filter((item) => item.uid !== companion.uid),
                      }))
                    }
                  >
                    <Trash2Icon aria-hidden="true" />
                    {party.remove}
                    <span className="sr-only"> {party.removeCompanion(index + 1)}</span>
                  </Button>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div data-party-field={`companions.${index}.name`}>
                    <FormField
                      id={`acompanhante-${companion.uid}`}
                      label={party.companionName}
                      error={nameError}
                    >
                      {(controlProps) => (
                        <Input
                          {...controlProps}
                          autoComplete="off"
                          value={companion.name}
                          onChange={(change) =>
                            setCompanion(companion.uid, { name: change.target.value })
                          }
                        />
                      )}
                    </FormField>
                  </div>
                  {info.asks_age_band ? (
                    <div data-party-field={`companions.${index}.age_band`}>
                      <FormField
                        id={`acompanhante-faixa-${companion.uid}`}
                        label={party.companionAgeBand}
                        error={bandError}
                      >
                        {(controlProps) => (
                          <NativeSelect
                            {...controlProps}
                            className="w-full"
                            value={companion.age_band}
                            onChange={(change) =>
                              setCompanion(companion.uid, {
                                age_band:
                                  info.age_bands.find((band) => band === change.target.value) ?? "",
                              })
                            }
                          >
                            <NativeSelectOption value="">{party.select}</NativeSelectOption>
                            {ageOptions.map((option) => (
                              <NativeSelectOption key={option.value} value={option.value}>
                                {option.label}
                              </NativeSelectOption>
                            ))}
                          </NativeSelect>
                        )}
                      </FormField>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
          {!draft.family && draft.companions.length < maxCompanions ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="self-start px-5 font-bold"
              onClick={() => setDraft(addCompanion)}
            >
              <PlusIcon aria-hidden="true" />
              {party.addCompanion}
            </Button>
          ) : null}
          {errorsOfParty.companions ? (
            <p data-party-field="companions" className="m-0 font-semibold text-destructive">
              {errorsOfParty.companions}
            </p>
          ) : null}
        </Section>
      ) : null}

      <Section step={hasPeopleStep ? 3 : 2} title={party.contribution}>
        {info.accepts_no_contribution ? (
          <ChoiceCards<PartyDraft["observation"]>
            name="observacao"
            legend={party.observation}
            value={draft.observation}
            onChange={(observation) => patch({ observation })}
            options={[
              { value: "NORMAL", label: party.canContribute },
              {
                value: "NAO_CONSIGO",
                label: party.cannotContribute,
                hint: party.cannotContributeHint,
              },
            ]}
            error={errorsOfParty.observation}
            fieldKey="observation"
          />
        ) : null}

        {draft.observation === "NORMAL" ? (
          <>
            {draft.family ? (
              <div className="flex items-start gap-3 rounded-xl border border-warning-foreground/30 bg-warning p-4 text-warning-foreground">
                <UsersIcon aria-hidden="true" className="mt-0.5 size-5 flex-none" />
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="m-0 font-bold">{party.familyNoticeTitle}</p>
                  <p className="m-0 text-[15px]">{party.familyNotice(familySizeOf(draft))}</p>
                </div>
              </div>
            ) : null}
            {info.accepts_pix ? (
              <ChoiceCards
                name="contribuicao"
                legend={party.howToContribute}
                value={draft.contribution}
                onChange={(contribution) => patch({ contribution })}
                options={contributionOptions}
                columns={contributionOptions.length === 3 ? 3 : 2}
                error={errorsOfParty.contribution}
                fieldKey="contribution"
              />
            ) : null}
            {draft.contribution === "AMBOS" && totalHint ? (
              <p className="m-0 font-bold">{totalHint}</p>
            ) : null}

            {takesItems(draft.contribution) ? (
              <fieldset
                className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0"
                aria-describedby={errorsOfParty.items ? "itens-dica itens-erro" : "itens-dica"}
                data-party-field="items"
              >
                <legend className="mb-1 p-0 font-bold">{party.whatToTake}</legend>
                <p id="itens-dica" className="m-0 text-sm text-muted-foreground">
                  {party.whatToTakeHint}
                </p>
                {grouped.map((group) => (
                  <div key={group.category} className="flex flex-col gap-2">
                    <p className="m-0 text-[13px] font-bold tracking-wider text-muted-foreground uppercase">
                      {CATEGORY_LABELS[group.category].plural}
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {group.items.map((item) => {
                        const id = `item-${item.id}`;
                        const out = item.remaining <= 0;
                        const quantity = draft.items[item.id];
                        return (
                          <div
                            key={item.id}
                            className="flex flex-col rounded-xl border border-border-strong bg-background px-3"
                          >
                            <div className="flex min-h-12 items-center gap-3">
                              <Checkbox
                                id={id}
                                disabled={out}
                                checked={quantity !== undefined}
                                onCheckedChange={(checked) => toggleItem(item.id, checked)}
                              />
                              <label
                                htmlFor={id}
                                className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2"
                              >
                                <span
                                  className={
                                    out
                                      ? "break-words text-muted-foreground line-through"
                                      : "break-words"
                                  }
                                >
                                  {item.name}
                                </span>
                                <span className="flex-none text-sm text-muted-foreground tabular-nums">
                                  {out ? party.soldOut : party.available(item.remaining)}
                                </span>
                              </label>
                            </div>
                            {quantity !== undefined && item.remaining > 1 ? (
                              <div className="flex items-center justify-between gap-3 border-t border-border py-2">
                                <span
                                  aria-hidden="true"
                                  className="text-[15px] text-muted-foreground"
                                >
                                  {party.quantity}
                                </span>
                                <Stepper
                                  label={item.name}
                                  value={quantity}
                                  max={Math.min(item.remaining, 999)}
                                  onChange={(next) =>
                                    setDraft((current) => ({
                                      ...current,
                                      items: { ...current.items, [item.id]: next },
                                    }))
                                  }
                                />
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {errorsOfParty.items ? (
                  <p id="itens-erro" className="m-0 font-semibold text-destructive">
                    {errorsOfParty.items}
                  </p>
                ) : null}
              </fieldset>
            ) : null}
          </>
        ) : null}
      </Section>

      {hasMinors ? <GuardianFields form={form} /> : null}

      <Honeypot {...register("website")} />

      <Controller
        control={control}
        name="consent"
        render={({ field }) => (
          <ConsentCheckbox
            id="consent"
            name={field.name}
            checked={field.value}
            onCheckedChange={field.onChange}
            error={errors.consent?.message}
          />
        )}
      />

      {general ? (
        <div
          role="alert"
          className="flex flex-col gap-2.5 rounded-xl border border-destructive/40 bg-destructive/5 p-3.5 text-destructive"
        >
          <span className="font-bold">{general}</span>
          <span className="flex flex-wrap gap-2.5">
            <Button type="submit" variant="outline" disabled={isSubmitting}>
              {text.retry}
            </Button>
            {whatsapp ? (
              <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClassName({ variant: "whatsapp" })}
              >
                {messages.common.whatsapp}
                <span className="sr-only"> {messages.forms.opensInNewTab}</span>
              </a>
            ) : null}
          </span>
        </div>
      ) : null}

      <Button
        type="submit"
        size="lg"
        className="min-h-[52px] px-5 font-bold"
        disabled={isSubmitting}
      >
        {isSubmitting ? <Spinner aria-hidden="true" data-icon="inline-start" /> : null}
        {isSubmitting ? text.sending : text.confirm}
      </Button>
    </form>
  );
}
