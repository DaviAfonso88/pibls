import * as z from "zod";
import { ruleMessages } from "~/shared/rule-messages";
import type { InventoryItem, InventoryItemInput } from "./api";
import {
  CONSERVATION_STATES,
  INVENTORY_CATEGORIES,
  INVENTORY_ITEM_KINDS,
  INVENTORY_UNITS,
} from "./labels";
import { inventoryMessages } from "./messages";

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
