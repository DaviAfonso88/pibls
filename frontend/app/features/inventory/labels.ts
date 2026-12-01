import { formatInteger } from "~/shared/format";
import { inventoryMessages } from "./messages";

/**
 * Os enums do almoxarifado (data-model.md → Enums) e os nomes que a equipe lê. Os mesmos valores estão nos enums PHP de
 * `app/Modules/Inventory/Enums`; a ordem aqui é a ordem das listas na tela.
 */

// Espaço sem quebra: o número e a unidade nunca ficam em linhas diferentes
const NBSP = String.fromCharCode(0x00a0);

export const INVENTORY_CATEGORIES = [
  "ESCRITORIO",
  "DESCARTAVEIS",
  "COPA_COZINHA",
  "LIMPEZA_HIGIENE",
  "MOBILIARIO",
  "SOM_VIDEO_ELETRONICOS",
  "DECORACAO_EVENTOS",
  "FERRAMENTAS_MANUTENCAO",
  "OUTROS",
] as const;
export type InventoryCategory = (typeof INVENTORY_CATEGORIES)[number];

export const categoryLabels: Record<InventoryCategory, string> = {
  ESCRITORIO: "Escritório e papelaria",
  DESCARTAVEIS: "Descartáveis",
  COPA_COZINHA: "Copa e cozinha",
  LIMPEZA_HIGIENE: "Limpeza e higiene",
  MOBILIARIO: "Mobiliário",
  SOM_VIDEO_ELETRONICOS: "Som, vídeo e eletrônicos",
  DECORACAO_EVENTOS: "Decoração e eventos",
  FERRAMENTAS_MANUTENCAO: "Ferramentas e manutenção",
  OUTROS: "Outros",
};

export const INVENTORY_ITEM_KINDS = ["CONSUMO", "PATRIMONIO"] as const;
export type InventoryItemKind = (typeof INVENTORY_ITEM_KINDS)[number];

export const itemKindLabels: Record<InventoryItemKind, string> = {
  CONSUMO: "Material de consumo",
  PATRIMONIO: "Patrimônio",
};

export const INVENTORY_UNITS = [
  "UNIDADE",
  "PACOTE",
  "CAIXA",
  "RESMA",
  "ROLO",
  "FRASCO",
  "GALAO",
  "FARDO",
  "PAR",
  "JOGO",
  "KIT",
] as const;
export type InventoryUnit = (typeof INVENTORY_UNITS)[number];

export const unitLabels: Record<InventoryUnit, string> = {
  UNIDADE: "Unidade",
  PACOTE: "Pacote",
  CAIXA: "Caixa",
  RESMA: "Resma",
  ROLO: "Rolo",
  FRASCO: "Frasco",
  GALAO: "Galão",
  FARDO: "Fardo",
  PAR: "Par",
  JOGO: "Jogo",
  KIT: "Kit",
};

/** A unidade escrita depois de um número: [uma, várias]. Por extenso, para o leitor de tela. */
const unitWords: Record<InventoryUnit, readonly [string, string]> = {
  UNIDADE: ["unidade", "unidades"],
  PACOTE: ["pacote", "pacotes"],
  CAIXA: ["caixa", "caixas"],
  RESMA: ["resma", "resmas"],
  ROLO: ["rolo", "rolos"],
  FRASCO: ["frasco", "frascos"],
  GALAO: ["galão", "galões"],
  FARDO: ["fardo", "fardos"],
  PAR: ["par", "pares"],
  JOGO: ["jogo", "jogos"],
  KIT: ["kit", "kits"],
};

/** `(30, "PACOTE")` → `30 pacotes`; `(1, "PACOTE")` → `1 pacote`. O número e a unidade não se separam de linha. */
export function formatQuantity(quantity: number, unit: InventoryUnit): string {
  const [one, many] = unitWords[unit];
  return `${formatInteger(quantity)}${NBSP}${Math.abs(quantity) === 1 ? one : many}`;
}

/** A diferença de uma movimentação, sempre com o sinal: "+5", "−3" (sinal de menos tipográfico). */
export function formatDelta(delta: number): string {
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "";
  return `${sign}${formatInteger(Math.abs(delta))}`;
}

/** A quantidade de uma movimentação com o sinal e a unidade: "+5 pacotes", "−1 pacote". */
export function formatSignedQuantity(delta: number, unit: InventoryUnit): string {
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "";
  return `${sign}${formatQuantity(Math.abs(delta), unit)}`;
}

/** Quem fez; conta desativada continua aparecendo, marcada com "(inativo)". */
export const authorName = (author: { name: string; is_active: boolean }): string =>
  author.is_active ? author.name : `${author.name} ${inventoryMessages.badges.inactiveUser}`;

export const CONSERVATION_STATES = ["NOVO", "BOM", "REGULAR", "RUIM"] as const;
export type ConservationState = (typeof CONSERVATION_STATES)[number];

export const conservationLabels: Record<ConservationState, string> = {
  NOVO: "Novo",
  BOM: "Bom",
  REGULAR: "Regular",
  RUIM: "Ruim",
};

export const INVENTORY_HISTORY_KINDS = [
  "CADASTRO",
  "ALTERACAO",
  "DESATIVACAO",
  "REATIVACAO",
  "SALDO_INICIAL",
  "ENTRADA",
  "SAIDA",
  "AJUSTE",
] as const;
export type InventoryHistoryKind = (typeof INVENTORY_HISTORY_KINDS)[number];

export const historyKindLabels: Record<InventoryHistoryKind, string> = {
  CADASTRO: "Cadastro",
  ALTERACAO: "Alteração",
  DESATIVACAO: "Desativação",
  REATIVACAO: "Reativação",
  SALDO_INICIAL: "Saldo inicial",
  ENTRADA: "Entrada",
  SAIDA: "Saída",
  AJUSTE: "Ajuste de contagem",
};

/** Os meses do ano, de 1 (janeiro) a 12. */
export const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

// O dia 15 em UTC não muda de mês em fuso nenhum
const monthName = new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" });

/** `10` → `outubro`. */
export const monthLabel = (month: number): string =>
  monthName.format(new Date(Date.UTC(2000, month - 1, 15)));

/** `10` → `Out`, para o título das colunas. */
export const monthShortLabel = (month: number): string => {
  const name = monthLabel(month);
  return `${name.charAt(0).toUpperCase()}${name.slice(1, 3)}`;
};

const monthList = new Intl.ListFormat("pt-BR", { type: "conjunction" });

/** O período por extenso: "outubro de 2026", "janeiro e março de 2026" ou "2026 (janeiro a dezembro)". */
export function describePeriod({
  year,
  months,
  whole_year: wholeYear,
}: {
  year: number;
  months: readonly number[];
  whole_year: boolean;
}): string {
  if (!wholeYear) return `${monthList.format(months.map(monthLabel))} de ${year}`;

  const last = months.at(-1) ?? 1;
  const span = last === 1 ? monthLabel(1) : `${monthLabel(1)} a ${monthLabel(last)}`;
  return `${year} (${span})`;
}
