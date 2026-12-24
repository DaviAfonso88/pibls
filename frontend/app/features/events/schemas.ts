import * as z from "zod";
import { SLUG_PATTERN } from "~/shared/lib/slug";
import { eventAdminMessages } from "./admin-messages";
import { FORM_FIELD_TYPES, MAX_FORM_FIELDS } from "./admin-api";
import { hasOptions, parseOptions } from "./event-model";
import { AGE_BANDS, FORM_MODELS, PARTY_CATEGORIES, PARTY_LIMITS } from "./party";
import { partyAdminMessages } from "./party-admin-messages";
import { parseMoneyCents } from "./party-admin";

const { form: text, builder: builderText } = eventAdminMessages;
const partyRules = partyAdminMessages.rules;

const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/**
 * Uma pergunta só com os tipos, sem as regras: na confraternização o construtor sai da tela e as perguntas não vão ao
 * servidor, então não podem barrar o salvamento com um erro que ninguém vê.
 */
const fieldDraftTypes = z.object({
  uid: z.string(),
  key: z.string(),
  label: z.string(),
  type: z.enum(FORM_FIELD_TYPES),
  required: z.boolean(),
  help_text: z.string(),
  sensitive: z.boolean(),
  min: z.string(),
  max: z.string(),
  options: z.string(),
});

/** Uma pergunta do formulário como a tela a edita (ver `FieldDraft`). O servidor repete estas regras (BR-031). */
export const fieldDraftSchema = z
  .object({
    uid: z.string(),
    key: z.string(),
    label: z
      .string()
      .trim()
      .min(1, builderText.questionRequired)
      .max(150, builderText.questionLength),
    type: z.enum(FORM_FIELD_TYPES),
    required: z.boolean(),
    help_text: z.string().trim().max(300, builderText.helpLength),
    sensitive: z.boolean(),
    min: z.string(),
    max: z.string(),
    options: z.string(),
  })
  .superRefine((field, context) => {
    if (hasOptions(field.type)) {
      const options = parseOptions(field.options);
      const distinct = new Set(options.map((option) => option.toLowerCase()));

      if (options.length < 2 || options.length > 30 || distinct.size !== options.length) {
        context.addIssue({
          code: "custom",
          path: ["options"],
          message: builderText.optionsInvalid,
        });
      }
    }

    if (field.type === "NUMBER") {
      const limits = (["min", "max"] as const).map((name) => {
        const raw = field[name].trim().replace(",", ".");
        if (raw === "") return null;
        const value = Number(raw);

        if (!Number.isFinite(value)) {
          context.addIssue({ code: "custom", path: [name], message: builderText.numberInvalid });
          return null;
        }
        return value;
      });

      const [min, max] = limits;
      if (min !== null && min !== undefined && max !== null && max !== undefined && min > max) {
        context.addIssue({ code: "custom", path: ["min"], message: builderText.limitsInvalid });
      }
    }
  });

/**
 * O formulário do evento (CAP-12). As datas são o valor de `<input type="datetime-local">` (hora de Brasília). As regras
 * de vagas contra os inscritos (BR-027) e de endereço único (BR-032) são do servidor; a tela mostra o que ele devolver.
 */
/** As regras da confraternização como a tela as edita: números como texto, o valor do Pix em reais (`40,00`). */
export const partySettingsSchema = z.object({
  accepts_pix: z.boolean(),
  pix_amount: z.string(),
  pix_slots: z.string(),
  pix_per_person: z.boolean(),
  accepts_no_contribution: z.boolean(),
  age_bands: z.array(z.enum(AGE_BANDS)),
  max_people: z.string(),
  max_companions: z.string(),
  asks_age_band: z.boolean(),
  accepts_family: z.boolean(),
});

/** Um item da confraternização como a tela o edita; `id` nulo é item novo, `used` vem do servidor. */
export const partyItemDraftSchema = z.object({
  uid: z.string(),
  id: z.number().nullable(),
  name: z.string(),
  category: z.enum(PARTY_CATEGORIES),
  quantity: z.string(),
  used: z.number(),
});

function wholeBetween(value: string, min: number, max: number): boolean {
  const clean = value.trim();
  return /^\d{1,6}$/.test(clean) && Number(clean) >= min && Number(clean) <= max;
}

/** As regras e os itens da confraternização (o servidor repete tudo; BR-108 é a única regra de negócio aqui). */
function checkParty(
  values: {
    party: z.infer<typeof partySettingsSchema>;
    party_items: z.infer<typeof partyItemDraftSchema>[];
  },
  context: z.RefinementCtx,
): void {
  const { party, party_items: items } = values;
  const issue = (path: (string | number)[], message: string) =>
    context.addIssue({ code: "custom", path, message });

  if (party.accepts_pix) {
    const cents = parseMoneyCents(party.pix_amount);
    if (cents === null || cents < 1 || cents > PARTY_LIMITS.pixCents) {
      issue(["party", "pix_amount"], partyRules.pixAmount);
    }
    if (!wholeBetween(party.pix_slots, 1, PARTY_LIMITS.pixSlots)) {
      issue(["party", "pix_slots"], partyRules.pixSlots);
    }
  }
  if (!wholeBetween(party.max_people, 0, PARTY_LIMITS.people)) {
    issue(["party", "max_people"], partyRules.maxPeople);
  }
  if (!wholeBetween(party.max_companions, 0, PARTY_LIMITS.companions)) {
    issue(["party", "max_companions"], partyRules.maxCompanions);
  }
  if (party.asks_age_band && party.age_bands.length === 0)
    issue(["party", "age_bands"], partyRules.ageBands);

  if (items.length > PARTY_LIMITS.items) issue(["party_items"], partyRules.itemsMax);
  const seen = new Set<string>();
  items.forEach((item, index) => {
    const name = item.name.trim().replace(/\s+/g, " ");
    if (name === "" || name.length > PARTY_LIMITS.itemName) {
      issue(["party_items", index, "name"], partyRules.itemName);
    } else {
      const key = name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
      if (seen.has(key)) issue(["party_items", index, "name"], partyRules.itemRepeated);
      seen.add(key);
    }
    if (!wholeBetween(item.quantity, 0, PARTY_LIMITS.itemQuantity)) {
      issue(["party_items", index, "quantity"], partyRules.itemQuantity);
    }
  });

  if (items.length === 0 && !party.accepts_pix) issue(["party_items"], partyRules.itemOrPix);
}

const eventFields = {
  title: z.string().trim().min(3, text.titleLength).max(150, text.titleLength),
  slug: z
    .string()
    .min(1, text.slugRequired)
    .max(160, text.slugInvalid)
    .regex(SLUG_PATTERN, text.slugInvalid),
  // Vazio = sem ministério responsável (ADR-025); quem só escreve no próprio já vem com ele escolhido e travado
  ministry_id: z.string(),
  description: z.string().max(20_000, text.descriptionLength),
  starts_at: z.string().regex(LOCAL_DATE_TIME, text.startsRequired),
  ends_at: z.string(),
  location: z.string().trim().min(1, text.locationRequired).max(200, text.locationLength),
  max_spots: z
    .string()
    .trim()
    .refine(
      (value) =>
        value === "" || (/^\d{1,6}$/.test(value) && Number(value) >= 1 && Number(value) <= 100_000),
      text.spotsInvalid,
    ),
  registration_deadline: z.string(),
  has_minors: z.boolean(),
  asks_participant_name: z.boolean(),
  asks_phone: z.boolean(),
  asks_email: z.boolean(),
  form_model: z.enum(FORM_MODELS),
  party: partySettingsSchema,
  party_items: z.array(partyItemDraftSchema),
};

/** As regras que valem nos dois modelos (as datas) e, na confraternização, as da festa. */
function checkEvent(
  values: {
    form_model: (typeof FORM_MODELS)[number];
    starts_at: string;
    ends_at: string;
    registration_deadline: string;
    party: z.infer<typeof partySettingsSchema>;
    party_items: z.infer<typeof partyItemDraftSchema>[];
  },
  context: z.RefinementCtx,
): void {
  if (values.form_model === "FESTA") checkParty(values, context);

  const startsAt = LOCAL_DATE_TIME.test(values.starts_at) ? values.starts_at : null;

  // As datas locais (AAAA-MM-DDTHH:mm, mesmo fuso) comparam bem como texto
  if (startsAt !== null && values.ends_at !== "" && values.ends_at < startsAt) {
    context.addIssue({ code: "custom", path: ["ends_at"], message: text.endBeforeStart });
  }

  if (
    startsAt !== null &&
    values.registration_deadline !== "" &&
    values.registration_deadline > startsAt
  ) {
    context.addIssue({
      code: "custom",
      path: ["registration_deadline"],
      message: text.deadlineAfterStart,
    });
  }
}

/** O evento com o formulário padrão: as perguntas do construtor valem (BR-031). */
export const eventSchema = z
  .object({
    ...eventFields,
    form_schema: z.array(fieldDraftSchema).max(MAX_FORM_FIELDS, builderText.limit(MAX_FORM_FIELDS)),
  })
  .superRefine(checkEvent);

/** A confraternização: as perguntas ficam guardadas na tela (para quem volta ao padrão), mas não são conferidas. */
export const partyEventSchema = z
  .object({ ...eventFields, form_schema: z.array(fieldDraftTypes) })
  .superRefine(checkEvent);

/** O esquema do modelo escolhido no formulário. */
export function eventSchemaFor(model: (typeof FORM_MODELS)[number]) {
  return model === "FESTA" ? partyEventSchema : eventSchema;
}

export type EventValues = z.infer<typeof eventSchema>;
