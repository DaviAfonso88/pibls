import { ApiError } from "~/shared/http/errors";
import type { AdminEvent, PartyConfigInput, PartyItemInput } from "./admin-api";
import { AGE_BANDS, type AgeBand, type PartyCategory } from "./party";

/*
 * A confraternização no cadastro do evento (ADR-031), sem tela: as regras e os itens como o formulário os edita (texto),
 * a conversão de e para a API e os nomes dos erros do servidor nos campos da tela.
 */

/** As regras como a tela as edita: números como texto e o valor do Pix em reais (`40,00`). */
export interface PartySettingsValues {
  accepts_pix: boolean;
  pix_amount: string;
  pix_slots: string;
  pix_per_person: boolean;
  accepts_no_contribution: boolean;
  age_bands: AgeBand[];
  max_people: string;
  max_companions: string;
  asks_age_band: boolean;
  accepts_family: boolean;
}

export interface PartyItemDraft {
  /** Só do navegador: a chave da lista e o id dos campos. */
  uid: string;
  /** Nulo = item novo. */
  id: number | null;
  name: string;
  category: PartyCategory;
  quantity: string;
  /** Unidades já escolhidas (do servidor; 0 no item novo). */
  used: number;
}

const money = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** `4000` → `40,00` */
export function centsToMoneyText(cents: number): string {
  return money.format(cents / 100);
}

/**
 * `40`, `40,5`, `40,00`, `1.234,56` e `R$ 40,00` → centavos; `null` se não for um valor. Com vírgula, o ponto é separador
 * de milhar; sem vírgula, `40.5` também vale (quem digita com ponto decimal).
 */
export function parseMoneyCents(text: string): number | null {
  let clean = text.replace(/R\$/i, "").replace(/\s+/g, "");
  if (clean === "") return null;
  if (clean.includes(",")) clean = clean.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

/** As regras de uma confraternização nova, iguais às do servidor (`PartyConfig::defaults`). */
export function defaultPartySettings(): PartySettingsValues {
  return {
    accepts_pix: true,
    pix_amount: centsToMoneyText(4000),
    pix_slots: "10",
    pix_per_person: false,
    accepts_no_contribution: true,
    age_bands: [...AGE_BANDS],
    max_people: "0",
    max_companions: "0",
    asks_age_band: true,
    accepts_family: false,
  };
}

/** Só os algarismos do que a pessoa digitou ou colou: os campos de quantidade não aceitam letra, sinal nem vírgula. */
export function onlyDigits(text: string): string {
  return text.replace(/\D/g, "");
}

/** Quantos algarismos cabem num número inteiro até `max` (99.999 → 5). */
export function digitsOf(max: number): number {
  return String(max).length;
}

let itemSequence = 0;

export function newItemUid(): string {
  itemSequence += 1;
  return `item-${itemSequence}`;
}

export function emptyPartyItem(): PartyItemDraft {
  return { uid: newItemUid(), id: null, name: "", category: "COMIDA", quantity: "1", used: 0 };
}

export function partySettingsOf(event: Pick<AdminEvent, "party_config">): PartySettingsValues {
  const config = event.party_config;
  if (!config) return defaultPartySettings();

  return {
    accepts_pix: config.accepts_pix,
    pix_amount: centsToMoneyText(config.pix_amount_cents),
    pix_slots: String(config.pix_slots),
    pix_per_person: config.pix_per_person,
    accepts_no_contribution: config.accepts_no_contribution,
    age_bands: AGE_BANDS.filter((band) => config.age_bands.includes(band)),
    max_people: String(config.max_people),
    max_companions: String(config.max_companions),
    asks_age_band: config.asks_age_band,
    accepts_family: config.accepts_family,
  };
}

export function partyItemsOf(event: Pick<AdminEvent, "party_items">): PartyItemDraft[] {
  return (event.party_items ?? []).map((item) => ({
    uid: newItemUid(),
    id: item.id,
    name: item.name,
    category: item.category,
    quantity: String(item.quantity),
    used: item.used,
  }));
}

function whole(text: string): number {
  const value = Number(text.trim());
  return Number.isInteger(value) ? value : 0;
}

/** As regras no formato da API. Com o Pix desligado, valor e vagas vão como estavam (o servidor guarda e ignora). */
export function partyConfigInput(values: PartySettingsValues): PartyConfigInput {
  return {
    accepts_pix: values.accepts_pix,
    pix_amount_cents: parseMoneyCents(values.pix_amount) ?? 0,
    pix_slots: whole(values.pix_slots),
    pix_per_person: values.pix_per_person,
    accepts_no_contribution: values.accepts_no_contribution,
    age_bands: values.age_bands,
    max_people: whole(values.max_people),
    max_companions: whole(values.max_companions),
    asks_age_band: values.asks_age_band,
    accepts_family: values.accepts_family,
  };
}

export function partyItemsInput(items: readonly PartyItemDraft[]): PartyItemInput[] {
  return items.map((item) => ({
    ...(item.id === null ? {} : { id: item.id }),
    name: item.name.trim().replace(/\s+/g, " "),
    category: item.category,
    quantity: whole(item.quantity),
  }));
}

/** O nome do campo da API (`party_config.pix_amount_cents`) no formulário da tela (`party.pix_amount`). */
export function partyFieldName(field: string): string {
  if (field === "party_config.pix_amount_cents") return "party.pix_amount";
  if (field.startsWith("party_config.")) return `party.${field.slice("party_config.".length)}`;
  return field;
}

/** O erro 422 com os campos da confraternização renomeados para os da tela; os outros erros passam como vieram. */
export function withPartyFieldNames(error: unknown): unknown {
  if (!(error instanceof ApiError) || !error.isValidation) return error;

  return new ApiError({
    status: error.status,
    code: error.code,
    message: error.message,
    details: error.details.map((detail) => ({ ...detail, field: partyFieldName(detail.field) })),
    traceId: error.traceId,
    retryAfterSeconds: error.retryAfterSeconds,
  });
}

/** Os nomes de campo da confraternização que a tela tem, para o `applyApiErrors` saber onde pôr cada erro. */
export function partyFieldNames(items: readonly PartyItemDraft[]): string[] {
  return [
    "party.accepts_pix",
    "party.pix_amount",
    "party.pix_slots",
    "party.pix_per_person",
    "party.accepts_no_contribution",
    "party.age_bands",
    "party.max_people",
    "party.max_companions",
    "party.asks_age_band",
    "party.accepts_family",
    "party_items",
    ...items.flatMap((_, index) => [
      `party_items.${index}.name`,
      `party_items.${index}.category`,
      `party_items.${index}.quantity`,
    ]),
  ];
}
