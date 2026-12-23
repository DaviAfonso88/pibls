import { digitsOnly, formatCnpj, toE164 } from "~/shared/format";
import type { AgeBand, PartyCategory } from "./api-shared";
import type { PartyPayload, PublicParty } from "./public-api";
import { partyMessages as text } from "./party-messages";

/*
 * A confraternização (ADR-031), sem tela: os modelos, as categorias e faixas etárias, a escolha que a pessoa monta no
 * formulário, o que vai para a API, a conferência antes do envio (as mesmas frases do servidor, BR-103 e BR-105) e o
 * lembrete do WhatsApp. O painel usa as mesmas constantes, então nada aqui importa código de painel.
 */

// As constantes moram no `api-shared` (leve), que a página do evento carrega de início; aqui só são repassadas
export { AGE_BANDS, FORM_MODELS, PARTY_CATEGORIES } from "./api-shared";
export type { AgeBand, FormModel, PartyCategory } from "./api-shared";

export const CATEGORY_LABELS: Record<PartyCategory, { label: string; plural: string }> = {
  COMIDA: { label: "Comida", plural: "Comidas" },
  BEBIDA: { label: "Bebida", plural: "Bebidas" },
  OUTROS: { label: "Outros", plural: "Outros" },
};

export const AGE_BAND_LABELS: Record<AgeBand, string> = {
  CRIANCA: "Criança",
  ADOLESCENTE: "Adolescente",
  JOVEM: "Jovem",
  ADULTO: "Adulto",
};

/** Os limites que o servidor confere (`PartyConfig`, `PartyRegistration`, `PartyItemList`). */
export const PARTY_LIMITS = {
  companions: 10,
  familyMin: 2,
  familyMax: 30,
  unitsPerItem: 999,
  items: 60,
  itemName: 60,
  itemQuantity: 99_999,
  invitedBy: 100,
  people: 10_000,
  pixSlots: 10_000,
  pixCents: 1_000_000,
} as const;

export type Contribution = "ITENS" | "PIX" | "AMBOS";
export type ParticipantType = "MEMBRO" | "CONVIDADO";

export interface CompanionDraft {
  /** Só do navegador: a chave da lista e o id dos campos. */
  uid: number;
  name: string;
  age_band: AgeBand | "";
}

/** A escolha que a pessoa monta no formulário. `items`: id do item → unidades. */
export interface PartyDraft {
  age_band: AgeBand | "";
  participant_type: ParticipantType | "";
  invited_by: string;
  observation: "NORMAL" | "NAO_CONSIGO";
  contribution: Contribution | "";
  items: Record<number, number>;
  companions: CompanionDraft[];
  /** Inscrição por família (BR-110): vale a quantidade, como texto, no lugar dos acompanhantes. */
  family: boolean;
  family_size: string;
}

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** `4000` → `R$ 40,00` */
export function formatMoney(cents: number): string {
  return currency.format(cents / 100);
}

/** `2× Refrigerante 2 L`, ou só o nome quando é uma unidade (como o servidor escreve nas respostas). */
export function itemText(item: { name: string; quantity: number }): string {
  return item.quantity > 1 ? `${item.quantity}× ${item.name}` : item.name;
}

export function takesItems(contribution: Contribution | ""): boolean {
  return contribution === "ITENS" || contribution === "AMBOS";
}

export function paysPix(contribution: Contribution | ""): boolean {
  return contribution === "PIX" || contribution === "AMBOS";
}

/** Sem o Pix não há o que escolher: quem contribui leva itens. */
export function emptyPartyDraft(party: Pick<PublicParty, "accepts_pix">): PartyDraft {
  return {
    age_band: "",
    participant_type: "",
    invited_by: "",
    observation: "NORMAL",
    contribution: party.accepts_pix ? "" : "ITENS",
    items: {},
    companions: [],
    family: false,
    family_size: "",
  };
}

let companionSequence = 0;

export function addCompanion(draft: PartyDraft): PartyDraft {
  companionSequence += 1;
  return {
    ...draft,
    companions: [...draft.companions, { uid: companionSequence, name: "", age_band: "" }],
  };
}

/** Quantos são da família, ou nulo: inscrição individual ou quantidade que não vale. */
export function familySizeOf(draft: Pick<PartyDraft, "family" | "family_size">): number | null {
  if (!draft.family || !/^\d{1,2}$/.test(draft.family_size)) return null;
  const size = Number(draft.family_size);
  return size >= PARTY_LIMITS.familyMin && size <= PARTY_LIMITS.familyMax ? size : null;
}

/** A família inteira ou titular + acompanhantes. */
export function peopleCount(
  draft: Pick<PartyDraft, "companions" | "family" | "family_size">,
): number {
  return draft.family ? (familySizeOf(draft) ?? 1) : 1 + draft.companions.length;
}

/** O valor do Pix desta inscrição: o do evento, vezes as pessoas quando ele cobra por pessoa. */
export function pixTotal(
  party: Pick<PublicParty, "pix_amount_cents" | "pix_per_person">,
  people: number,
): number {
  return party.pix_per_person ? party.pix_amount_cents * people : party.pix_amount_cents;
}

/** Quantos acompanhantes cabem: o máximo do evento, limitado às vagas de pessoas que restam. */
export function companionLimit(party: Pick<PublicParty, "max_companions" | "people_left">): number {
  const left = party.people_left;
  return left === null || left === undefined
    ? party.max_companions
    : Math.max(0, Math.min(party.max_companions, left - 1));
}

/** O maior tamanho de família que cabe: o teto da regra, limitado às vagas de pessoas que restam. */
export function familyLimit(party: Pick<PublicParty, "people_left">): number {
  return Math.min(PARTY_LIMITS.familyMax, party.people_left ?? PARTY_LIMITS.familyMax);
}

/**
 * Sem "não consigo contribuir" e sem nada para escolher (itens e vagas de Pix acabaram), não há como concluir a inscrição:
 * a página mostra "Contribuições esgotadas" no lugar do formulário.
 */
export function nothingLeft(party: PublicParty): boolean {
  return (
    !party.accepts_no_contribution &&
    party.items.every((item) => item.remaining <= 0) &&
    !(party.accepts_pix && party.pix_slots_left > 0)
  );
}

/** As vagas de pessoas acabaram (o evento tem limite e ele foi atingido). */
export function peopleFull(party: Pick<PublicParty, "people_left">): boolean {
  return party.people_left !== null && party.people_left !== undefined && party.people_left <= 0;
}

/** Depois de uma recusa por falta (BR-104): ajusta a escolha ao que ainda existe. */
export function fitToAvailability(draft: PartyDraft, party: PublicParty): PartyDraft {
  const items: Record<number, number> = {};
  for (const [id, quantity] of Object.entries(draft.items)) {
    const remaining = party.items.find((item) => item.id === Number(id))?.remaining ?? 0;
    if (remaining > 0) items[Number(id)] = Math.min(quantity, remaining);
  }

  let { contribution } = draft;
  if (party.pix_slots_left <= 0) {
    if (contribution === "PIX") contribution = "";
    if (contribution === "AMBOS") contribution = "ITENS";
  }

  const limit = companionLimit(party);
  return {
    ...draft,
    items,
    contribution,
    companions: draft.companions.slice(0, limit),
  };
}

function cleanText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function isPersonName(value: string): boolean {
  const name = cleanText(value);
  return name.length >= 2 && name.length <= 120 && /\p{L}/u.test(name);
}

function normalized(value: string): string {
  return cleanText(value).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * A conferência antes do envio, com as frases do servidor (BR-103, BR-105). As chaves são as da API sem o `party.`
 * (`age_band`, `companions.0.name`…). Vazio = pode enviar; o servidor confere tudo de novo, mais o estoque (BR-104).
 */
export function partyErrors(draft: PartyDraft, party: PublicParty): Record<string, string> {
  const errors: Record<string, string> = {};

  if (party.asks_age_band && draft.age_band === "") errors.age_band = text.rules.ageBand;
  if (draft.participant_type === "") errors.participant_type = text.rules.participantType;
  if (
    draft.participant_type === "CONVIDADO" &&
    (cleanText(draft.invited_by) === "" ||
      cleanText(draft.invited_by).length > PARTY_LIMITS.invitedBy)
  ) {
    errors.invited_by = text.rules.invitedBy;
  }

  if (draft.family) {
    const size = familySizeOf(draft);
    // Sem vaga nem para duas pessoas, a frase fala do teto da regra; quem recusa pela vaga é o servidor (BR-104)
    const limit = Math.max(PARTY_LIMITS.familyMin, familyLimit(party));
    if (size === null || size > limit) errors.family_size = text.rules.familySize(limit);
  }

  const companions = draft.family ? [] : draft.companions;
  const seen = new Set<string>();
  companions.forEach((companion, index) => {
    if (!isPersonName(companion.name))
      errors[`companions.${index}.name`] = text.rules.companionName;
    if (party.asks_age_band && companion.age_band === "") {
      errors[`companions.${index}.age_band`] = text.rules.ageBand;
    }

    const key = normalized(companion.name);
    if (key !== "" && seen.has(key)) errors.companions = text.rules.companionsRepeated;
    seen.add(key);
  });
  if (companions.length > party.max_companions) {
    errors.companions = text.rules.companionsMax(party.max_companions);
  }

  if (draft.observation === "NORMAL") {
    if (draft.contribution === "") errors.contribution = text.rules.contribution;
    else if (takesItems(draft.contribution) && Object.keys(draft.items).length === 0) {
      errors.items = text.rules.items;
    }
  }

  return errors;
}

/** A escolha no formato da API: itens só quando a pessoa leva itens, contribuição só quando ela contribui. */
export function partyPayload(draft: PartyDraft): PartyPayload {
  const contributes = draft.observation === "NORMAL";
  const withItems = contributes && takesItems(draft.contribution);
  const familySize = familySizeOf(draft);

  return {
    ...(draft.age_band === "" ? {} : { age_band: draft.age_band }),
    participant_type: draft.participant_type,
    ...(draft.participant_type === "CONVIDADO" ? { invited_by: cleanText(draft.invited_by) } : {}),
    observation: draft.observation,
    ...(contributes && draft.contribution !== "" ? { contribution: draft.contribution } : {}),
    items: withItems
      ? Object.entries(draft.items).map(([id, quantity]) => ({ item_id: Number(id), quantity }))
      : [],
    companions: draft.family
      ? []
      : draft.companions.map((companion) => ({
          name: cleanText(companion.name),
          ...(companion.age_band === "" ? {} : { age_band: companion.age_band }),
        })),
    ...(familySize === null ? {} : { family_size: familySize }),
  };
}

/** O que a inscrição leva, para o lembrete: itens, Pix (nulo = não contribui assim) e acompanhantes. */
export interface PartyCommitment {
  items: { name: string; quantity: number }[];
  pixCents: number | null;
  companions: string[];
  /** Quantos são da família; ausente ou nulo na inscrição individual. */
  familySize?: number | null;
}

export interface PartyReminder {
  /** `own`: a pessoa salva no próprio WhatsApp. `team`: a equipe manda para a pessoa, pelo painel. */
  from: "own" | "team";
  name: string;
  /** O número da inscrição; nulo quando o servidor não o devolveu. */
  number: number | null;
  event: string;
  when: string;
  location: string | null;
  commitment: PartyCommitment;
  /** A chave Pix já formatada; sem ela, o lembrete não fala de chave. */
  pixKey: string | null;
}

/** O texto do lembrete, com o negrito do WhatsApp (`*…*`). */
export function partyReminderText(reminder: PartyReminder): string {
  const own = reminder.from === "own";
  const first = reminder.name.trim().split(/\s+/)[0] ?? "";
  const number = reminder.number === null ? "" : ` (nº ${reminder.number})`;
  const blocks = [
    own
      ? text.reminder.ownIntro(reminder.event, number)
      : text.reminder.teamIntro(first, reminder.event, number),
  ];

  const { items, pixCents, companions, familySize } = reminder.commitment;
  if (items.length > 0) {
    blocks.push(
      [
        own ? text.reminder.ownItems : text.reminder.teamItems,
        ...items.map((item) => `• ${itemText(item)}`),
      ].join("\n"),
    );
  }
  if (pixCents !== null) {
    const line = `${text.reminder.pix} ${formatMoney(pixCents)}`;
    blocks.push(reminder.pixKey ? `${line}\n${text.reminder.pixKey(reminder.pixKey)}` : line);
  }
  if (companions.length > 0) blocks.push(`${text.reminder.companions} ${companions.join(", ")}`);
  if (familySize != null) blocks.push(text.reminder.family(familySize));
  blocks.push(
    [
      `${text.reminder.when} ${reminder.when}`,
      reminder.location ? `${text.reminder.where} ${reminder.location}` : null,
    ]
      .filter((line): line is string => line !== null)
      .join("\n"),
  );
  if (!own) blocks.push(text.reminder.closing);

  return blocks.join("\n\n");
}

/** Abre a conversa com o telefone informado já com o texto escrito; o envio é manual. Nulo se o telefone não vale. */
export function whatsappToPhone(phone: string | null | undefined, message: string): string | null {
  const e164 = phone ? toE164(phone) : null;
  return e164 === null
    ? null
    : `https://wa.me/${e164.slice(1)}?text=${encodeURIComponent(message)}`;
}

/** A chave Pix como a pessoa lê: CNPJ formatado quando é um; senão, como está nas configurações. */
export function displayPixKey(key: string): string {
  return digitsOnly(key).length === 14 && /^[\d./-]+$/.test(key) ? formatCnpj(key) : key;
}
