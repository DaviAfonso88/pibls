import { PlusIcon, Trash2Icon } from "lucide-react";
import type { ComponentProps } from "react";
import type { FieldErrors, UseFormRegisterReturn, UseFormReturn } from "react-hook-form";
import { Button } from "~/shared/ui/button";
import { FormField } from "~/shared/ui/form-field";
import { Input } from "~/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "~/shared/ui/native-select";
import {
  AGE_BANDS,
  AGE_BAND_LABELS,
  CATEGORY_LABELS,
  PARTY_CATEGORIES,
  PARTY_LIMITS,
  type AgeBand,
} from "../../party";
import { digitsOf, emptyPartyItem, onlyDigits, type PartyItemDraft } from "../../party-admin";
import { partyAdminMessages } from "../../party-admin-messages";
import type { EventValues } from "../../schemas";

const text = partyAdminMessages.editor;

function errorOf(errors: FieldErrors<EventValues>, index: number, key: "name" | "quantity") {
  return errors.party_items?.[index]?.[key]?.message;
}

/** Um campo do React Hook Form que só guarda algarismos: letras, sinais e vírgulas somem ao digitar ou colar. */
function digitsField(registration: UseFormRegisterReturn): UseFormRegisterReturn {
  return {
    ...registration,
    onChange: (event: { target: HTMLInputElement; type?: string }) => {
      event.target.value = onlyDigits(event.target.value);
      return registration.onChange(event);
    },
  };
}

/** Os atributos de um campo de número inteiro: teclado numérico no celular e o tamanho do maior valor aceito. */
function wholeNumberInput(max: number) {
  return {
    type: "text",
    inputMode: "numeric",
    pattern: "[0-9]*",
    autoComplete: "off",
    maxLength: digitsOf(max),
  } as const;
}

/** Uma caixa de marcar com o rótulo inteiro clicável (44 px de altura). */
function CheckRow({
  id,
  label,
  hint,
  disabled,
  ...input
}: {
  id: string;
  label: string;
  hint?: string;
  disabled?: boolean;
} & Omit<ComponentProps<"input">, "id" | "type">) {
  return (
    <label htmlFor={id} className="flex min-h-11 items-start gap-2.5">
      <input
        id={id}
        type="checkbox"
        className="mt-3 size-5 flex-none"
        aria-describedby={hint ? `${id}-dica` : undefined}
        disabled={disabled}
        {...input}
      />
      <span className="flex flex-col py-2">
        <span>{label}</span>
        {hint ? (
          <span id={`${id}-dica`} className="text-sm text-muted-foreground">
            {hint}
          </span>
        ) : null}
      </span>
    </label>
  );
}

/**
 * As regras e os itens da confraternização (ADR-031), no lugar do construtor de perguntas: participantes e acompanhantes,
 * faixas etárias aceitas (que abrem ao marcar a opção), inscrição por família (ADR-032), a contribuição com Pix (valor, vagas, por pessoa), "Não consigo contribuir agora" e a lista de
 * itens por categoria com a quantidade que o evento precisa. Item já escolhido mostra quantos foram e não tem o botão de
 * remover (BR-107); o servidor confere do mesmo jeito.
 */
export function PartyEditor({
  form,
  disabled,
}: {
  form: UseFormReturn<EventValues>;
  disabled: boolean;
}) {
  const {
    register,
    setValue,
    watch,
    formState: { errors },
  } = form;
  const party = watch("party");
  const items = watch("party_items");

  function setItems(next: PartyItemDraft[]): void {
    setValue("party_items", next, {
      shouldDirty: true,
      shouldValidate: errors.party_items !== undefined,
    });
  }

  function setItem(index: number, next: Partial<PartyItemDraft>): void {
    setItems(items.map((item, position) => (position === index ? { ...item, ...next } : item)));
  }

  function toggleBand(band: AgeBand, checked: boolean): void {
    setValue(
      "party.age_bands",
      AGE_BANDS.filter((each) => (each === band ? checked : party.age_bands.includes(each))),
      { shouldDirty: true, shouldValidate: errors.party?.age_bands !== undefined },
    );
  }

  const itemsError = errors.party_items?.message ?? errors.party_items?.root?.message;

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="m-0 grid min-w-0 gap-4 border-0 p-0 sm:grid-cols-2" disabled={disabled}>
        <legend className="mb-2 p-0 font-bold">{text.people}</legend>
        <FormField
          id="festa-limite"
          label={text.maxPeople}
          hint={text.maxPeopleHint}
          error={errors.party?.max_people?.message}
        >
          {(control) => (
            <Input
              {...control}
              {...wholeNumberInput(PARTY_LIMITS.people)}
              className="max-w-40"
              {...digitsField(register("party.max_people"))}
            />
          )}
        </FormField>
        <FormField
          id="festa-acompanhantes"
          label={text.maxCompanions}
          hint={text.maxCompanionsHint}
          error={errors.party?.max_companions?.message}
        >
          {(control) => (
            <Input
              {...control}
              {...wholeNumberInput(PARTY_LIMITS.companions)}
              className="max-w-40"
              {...digitsField(register("party.max_companions"))}
            />
          )}
        </FormField>
        <div className="sm:col-span-2">
          <CheckRow
            id="festa-aceita-familia"
            label={text.acceptsFamily}
            hint={text.acceptsFamilyHint}
            {...register("party.accepts_family")}
          />
          <CheckRow
            id="festa-pede-faixa"
            label={text.asksAgeBand}
            hint={text.asksAgeBandHint}
            {...register("party.asks_age_band")}
          />
        </div>
        {party.asks_age_band ? (
          <fieldset
            className="m-0 ml-7 flex min-w-0 flex-col gap-1 border-0 p-0 sm:col-span-2"
            aria-describedby={errors.party?.age_bands ? "festa-faixas-erro" : undefined}
          >
            <legend className="mb-1 p-0 font-bold">{text.ageBands}</legend>
            <div className="grid gap-x-4 sm:grid-cols-4" data-field="party.age_bands">
              {AGE_BANDS.map((band) => (
                <CheckRow
                  key={band}
                  id={`festa-faixa-${band}`}
                  label={AGE_BAND_LABELS[band]}
                  checked={party.age_bands.includes(band)}
                  onChange={(change) => toggleBand(band, change.target.checked)}
                  disabled={disabled}
                />
              ))}
            </div>
            {errors.party?.age_bands?.message ? (
              <p id="festa-faixas-erro" className="m-0 text-sm font-semibold text-destructive">
                {errors.party.age_bands.message}
              </p>
            ) : null}
          </fieldset>
        ) : null}
      </fieldset>

      <fieldset className="m-0 grid min-w-0 gap-4 border-0 p-0 sm:grid-cols-2" disabled={disabled}>
        <legend className="mb-2 p-0 font-bold">{text.pixLegend}</legend>
        <div className="sm:col-span-2">
          <CheckRow
            id="festa-aceita-pix"
            label={text.acceptsPix}
            hint={text.pixNote}
            {...register("party.accepts_pix")}
          />
        </div>
        {party.accepts_pix ? (
          <>
            <FormField
              id="festa-valor"
              label={text.pixAmount}
              error={errors.party?.pix_amount?.message}
            >
              {(control) => (
                <Input
                  {...control}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  className="max-w-40"
                  placeholder="40,00…"
                  {...register("party.pix_amount")}
                />
              )}
            </FormField>
            <FormField
              id="festa-vagas"
              label={text.pixSlots}
              hint={text.pixSlotsHint}
              error={errors.party?.pix_slots?.message}
            >
              {(control) => (
                <Input
                  {...control}
                  {...wholeNumberInput(PARTY_LIMITS.pixSlots)}
                  className="max-w-40"
                  {...digitsField(register("party.pix_slots"))}
                />
              )}
            </FormField>
            <div className="sm:col-span-2">
              <CheckRow
                id="festa-por-pessoa"
                label={text.pixPerPerson}
                {...register("party.pix_per_person")}
              />
            </div>
          </>
        ) : null}
      </fieldset>

      <fieldset className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0" disabled={disabled}>
        <legend className="mb-2 p-0 font-bold">{text.noContributionLegend}</legend>
        <CheckRow
          id="festa-nao-contribui"
          label={text.acceptsNoContribution}
          hint={text.acceptsNoContributionHint}
          {...register("party.accepts_no_contribution")}
        />
      </fieldset>

      <fieldset
        className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0"
        disabled={disabled}
        aria-describedby="festa-itens-dica"
      >
        <legend className="mb-1 p-0 font-bold">{text.itemsLegend}</legend>
        <p id="festa-itens-dica" className="m-0 text-sm text-muted-foreground">
          {text.itemsHint}
        </p>
        {items.length === 0 ? (
          <p className="m-0 text-[15px] text-muted-foreground">{text.noItems}</p>
        ) : null}
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {items.map((item, index) => {
            const nameError = errorOf(errors, index, "name");
            const quantityError = errorOf(errors, index, "quantity");
            const label = item.name.trim() === "" ? text.itemNumber(index + 1) : item.name;
            return (
              <li
                key={item.uid}
                className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-[1fr_11rem_8rem_auto] sm:items-start"
              >
                <FormField id={`${item.uid}-nome`} label={text.item} error={nameError}>
                  {(control) => (
                    <Input
                      {...control}
                      type="text"
                      autoComplete="off"
                      maxLength={PARTY_LIMITS.itemName}
                      value={item.name}
                      onChange={(change) => setItem(index, { name: change.target.value })}
                    />
                  )}
                </FormField>
                <FormField id={`${item.uid}-categoria`} label={text.category}>
                  {(control) => (
                    <NativeSelect
                      {...control}
                      className="w-full"
                      value={item.category}
                      onChange={(change) =>
                        setItem(index, {
                          category:
                            PARTY_CATEGORIES.find((each) => each === change.target.value) ??
                            item.category,
                        })
                      }
                    >
                      {PARTY_CATEGORIES.map((category) => (
                        <NativeSelectOption key={category} value={category}>
                          {CATEGORY_LABELS[category].label}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  )}
                </FormField>
                <FormField
                  id={`${item.uid}-quantidade`}
                  label={text.quantity}
                  hint={item.used > 0 ? text.chosen(item.used) : undefined}
                  error={quantityError}
                >
                  {(control) => (
                    <Input
                      {...control}
                      {...wholeNumberInput(PARTY_LIMITS.itemQuantity)}
                      value={item.quantity}
                      onChange={(change) =>
                        setItem(index, { quantity: onlyDigits(change.target.value) })
                      }
                    />
                  )}
                </FormField>
                {item.used === 0 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 self-end text-destructive hover:text-destructive sm:mt-7 sm:self-start"
                    aria-label={text.removeItem(label)}
                    onClick={() => setItems(items.filter((_, position) => position !== index))}
                  >
                    <Trash2Icon aria-hidden="true" />
                  </Button>
                ) : (
                  <span aria-hidden="true" className="hidden size-11 sm:block" />
                )}
              </li>
            );
          })}
        </ul>
        {itemsError ? (
          <p role="alert" tabIndex={-1} className="m-0 font-semibold text-destructive">
            {itemsError}
          </p>
        ) : null}
        {items.length < PARTY_LIMITS.items ? (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="self-start px-5 font-bold"
            onClick={() => setItems([...items, emptyPartyItem()])}
          >
            <PlusIcon aria-hidden="true" />
            {text.addItem}
          </Button>
        ) : null}
      </fieldset>
    </div>
  );
}
