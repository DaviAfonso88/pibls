import * as z from "zod";
import { formatInteger } from "~/shared/format";
import { ruleMessages } from "~/shared/rule-messages";
import type { InventoryItem, InventoryItemInput, MovementInput } from "./api";
import {
  CONSERVATION_STATES,
  INVENTORY_CATEGORIES,
  INVENTORY_ITEM_KINDS,
  INVENTORY_UNITS,
} from "./labels";
import { inventoryMessages, inventoryRuleMessages as rules } from "./messages";

const text = inventoryMessages.form;

/** De 0 a 999.999: até seis algarismos, sem sinal, vírgula ou ponto. */
const WHOLE_NUMBER = /^\d{1,6}$/;

/** O nome como o servidor o grava: sem espaços nas pontas nem repetidos (BR-090). */
export const squishName = (value: string): string => value.replace(/\s+/g, " ").trim();

/** Uma opção obrigatória de lista fixa: o campo começa vazio e sai com o tipo da lista. */
function choice<const T extends string>(options: readonly T[]) {
  return z.string().transform((value, context): T => {
    const found = options.find((option) => option === value);
    if (found !== undefined) return found;
    context.addIssue({ code: "custom", message: ruleMessages.required });
    return z.NEVER;
  });
}

/**
 * O formulário do item (contracts/admin-screens.md §2). Os campos são texto, como no HTML; vazio = ausente. A quantidade
 * inicial só existe no cadastro: depois, a quantidade muda só por movimentação (BR-091). O servidor confere de novo.
 */
export function itemSchema(mode: "create" | "edit") {
  return z.object({
    name: z
      .string()
      .transform(squishName)
      .pipe(z.string().min(2, text.nameLength).max(120, text.nameLength)),
    category: choice(INVENTORY_CATEGORIES),
    kind: choice(INVENTORY_ITEM_KINDS),
    unit: choice(INVENTORY_UNITS),
    initial_quantity: z
      .string()
      .trim()
      .refine((value) => mode === "edit" || WHOLE_NUMBER.test(value), text.wholeNumber),
    minimum_quantity: z
      .string()
      .trim()
      .refine((value) => value === "" || WHOLE_NUMBER.test(value), text.wholeNumber),
    location: z.string().trim().max(120, text.locationLength),
    conservation_state: z.string(),
    notes: z.string().trim().max(1000, text.notesLength),
  });
}

type Schema = ReturnType<typeof itemSchema>;
/** O que os campos guardam enquanto a pessoa digita. */
export type ItemFormValues = z.input<Schema>;
/** O que sai da validação. */
export type ItemFormData = z.output<Schema>;

export const ITEM_FIELDS = [
  "name",
  "category",
  "kind",
  "unit",
  "initial_quantity",
  "minimum_quantity",
  "location",
  "conservation_state",
  "notes",
] as const satisfies readonly (keyof ItemFormValues)[];

export function toFormValues(item: InventoryItem | null): ItemFormValues {
  return {
    name: item?.name ?? "",
    category: item?.category ?? "",
    kind: item?.kind ?? "",
    unit: item?.unit ?? "",
    initial_quantity: "",
    minimum_quantity: item?.minimum_quantity?.toString() ?? "",
    location: item?.location ?? "",
    conservation_state: item?.conservation_state ?? "",
    notes: item?.notes ?? "",
  };
}

const orNull = (value: string): string | null => (value === "" ? null : value);

export function toItemInput(data: ItemFormData): InventoryItemInput {
  return {
    name: data.name,
    category: data.category,
    kind: data.kind,
    unit: data.unit,
    location: orNull(data.location),
    minimum_quantity: data.minimum_quantity === "" ? null : Number(data.minimum_quantity),
    // BR-100: material de consumo não tem estado de conservação, mesmo que o campo tenha sido preenchido antes
    conservation_state:
      data.kind === "PATRIMONIO"
        ? (CONSERVATION_STATES.find((state) => state === data.conservation_state) ?? null)
        : null,
    notes: orNull(data.notes),
  };
}

/* ---- movimentação ---- */

export const MOVEMENT_TYPES = ["ENTRADA", "SAIDA", "AJUSTE"] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

export const MAX_BALANCE = 999_999;

/** A quantidade digitada, quando é um número inteiro de 0 a 999.999. */
export const wholeNumber = (value: string): number | null =>
  WHOLE_NUMBER.test(value.trim()) ? Number(value.trim()) : null;

/** Por que a quantidade não serve para este tipo, com o saldo que a tela conhece (BR-092, BR-093). */
function amountProblem(type: MovementType, value: string, balance: number): string | null {
  if (type === "AJUSTE") {
    const counted = wholeNumber(value);
    if (counted === null) return inventoryMessages.movement.countedWholeNumber;
    return counted === balance ? rules.nothingToAdjust : null;
  }

  const amount = /^\d+$/.test(value) ? Number(value) : 0;
  if (amount === 0) return rules.positiveQuantity;
  if (type === "SAIDA") {
    return amount > balance ? rules.insufficientStock.replace("N", formatInteger(balance)) : null;
  }
  return balance + amount > MAX_BALANCE ? rules.stockLimit : null;
}

/** O diálogo de movimentação (contracts/admin-screens.md §4). O servidor confere de novo, com o saldo travado. */
export function movementSchema(type: MovementType, balance: number) {
  return z.object({
    amount: z
      .string()
      .trim()
      .transform((value, context): number => {
        const problem = amountProblem(type, value, balance);
        if (problem === null) return Number(value);
        context.addIssue({ code: "custom", message: problem });
        return z.NEVER;
      }),
    note: z
      .string()
      .trim()
      .max(500, rules.noteLength)
      .refine((value) => type !== "AJUSTE" || value !== "", rules.adjustmentNote),
  });
}

type MovementSchema = ReturnType<typeof movementSchema>;
export type MovementFormValues = z.input<MovementSchema>;
export type MovementFormData = z.output<MovementSchema>;

export function toMovementInput(type: MovementType, data: MovementFormData): MovementInput {
  return type === "AJUSTE"
    ? { type, counted_quantity: data.amount, note: data.note }
    : { type, quantity: data.amount, note: orNull(data.note) };
}
