import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { api } from "~/shared/http/client";
import { downloadFile } from "~/shared/http/download";
import {
  array,
  boolean,
  nullish,
  number,
  object,
  oneOf,
  schema,
  string,
  type Parser,
} from "~/shared/http/parsers";
import { STALE_TIME } from "~/shared/lib/query-client";
import {
  CONSERVATION_STATES,
  INVENTORY_CATEGORIES,
  INVENTORY_HISTORY_KINDS,
  INVENTORY_ITEM_KINDS,
  INVENTORY_UNITS,
  MONTHS,
  type ConservationState,
  type InventoryCategory,
  type InventoryItemKind,
  type InventoryUnit,
} from "./labels";

/* O almoxarifado no painel (spec 002). Contrato: `specs/002-controle-estoque-almoxarifado/contracts/openapi.yaml`. */

const author = object({ id: number, name: string, is_active: boolean });

const itemShape = {
  id: number,
  name: string,
  category: oneOf(INVENTORY_CATEGORIES),
  kind: oneOf(INVENTORY_ITEM_KINDS),
  unit: oneOf(INVENTORY_UNITS),
  quantity: number,
  minimum_quantity: nullish(number),
  location: nullish(string),
  is_active: boolean,
  needs_restock: boolean,
};

const listItem = object(itemShape);

const itemDetail = object({
  ...itemShape,
  conservation_state: nullish(oneOf(CONSERVATION_STATES)),
  notes: nullish(string),
  version: number,
  last_movement_at: nullish(string),
  created_by: author,
  created_at: string,
  updated_by: author,
  updated_at: string,
});

export type InventoryItemSummary = ReturnType<typeof listItem>;
export type InventoryItem = ReturnType<typeof itemDetail>;

/* ---- lista e filtros ---- */

export const INVENTORY_STATUS_FILTERS = ["ativos", "inativos", "todos"] as const;
export type InventoryStatusFilter = (typeof INVENTORY_STATUS_FILTERS)[number];

const API_STATUS: Record<InventoryStatusFilter, "active" | "inactive" | "all"> = {
  ativos: "active",
  inativos: "inactive",
  todos: "all",
};

export interface InventoryFilters {
  search: string;
  category: InventoryCategory | null;
  kind: InventoryItemKind | null;
  location: string;
  status: InventoryStatusFilter;
  /** Só os itens com o selo "Repor" (BR-099). */
  belowMinimum: boolean;
  page: number;
}

export const NO_FILTERS: InventoryFilters = {
  search: "",
  category: null,
  kind: null,
  location: "",
  status: "ativos",
  belowMinimum: false,
  page: 1,
};

function pick<T extends string>(values: readonly T[], value: string | null): T | null {
  return values.find((candidate) => candidate === value) ?? null;
}

/** Os filtros moram no endereço, em pt-BR; valor desconhecido é ignorado (o padrão não aparece nele). */
export function filtersFromParams(params: URLSearchParams): InventoryFilters {
  const page = Number(params.get("pagina"));

  return {
    search: params.get("busca")?.trim().slice(0, 120) ?? "",
    category: pick(INVENTORY_CATEGORIES, params.get("categoria")),
    kind: pick(INVENTORY_ITEM_KINDS, params.get("tipo")),
    location: params.get("local")?.slice(0, 120) ?? "",
    status: pick(INVENTORY_STATUS_FILTERS, params.get("situacao")) ?? "ativos",
    belowMinimum: params.get("abaixo_do_minimo") === "1",
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export function paramsFromFilters(filters: InventoryFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.search !== "") params.set("busca", filters.search);
  if (filters.category !== null) params.set("categoria", filters.category);
  if (filters.kind !== null) params.set("tipo", filters.kind);
  if (filters.location !== "") params.set("local", filters.location);
  if (filters.status !== "ativos") params.set("situacao", filters.status);
  if (filters.belowMinimum) params.set("abaixo_do_minimo", "1");
  if (filters.page > 1) params.set("pagina", String(filters.page));
  return params;
}

/** O endereço da lista com estes filtros (links de página e o "Ver item inativo" do formulário). */
export function inventoryListPath(filters: Partial<InventoryFilters> = {}): string {
  const query = paramsFromFilters({ ...NO_FILTERS, ...filters }).toString();
  return query === "" ? "/admin/almoxarifado" : `/admin/almoxarifado?${query}`;
}

const itemList = schema(
  object({
    data: array(listItem),
    meta: object({
      page: number,
      per_page: number,
      total: number,
      last_page: number,
      locations: array(string),
    }),
  }),
);

const ITEMS_PATH = "/api/admin/inventory/items";

/** Os filtros da lista como a API os recebe (sem a página): os mesmos da planilha. */
function apiFilters(filters: InventoryFilters) {
  return {
    q: filters.search || undefined,
    category: filters.category ?? undefined,
    kind: filters.kind ?? undefined,
    location: filters.location || undefined,
    status: filters.status === "ativos" ? undefined : API_STATUS[filters.status],
    below_minimum: filters.belowMinimum ? 1 : undefined,
  };
}

/** A planilha dos itens com os filtros da tela, sem paginar (FR-024). */
export function downloadInventoryCsv(filters: InventoryFilters) {
  return downloadFile(`${ITEMS_PATH}/export.csv`, { query: apiFilters(filters) });
}

export function inventoryItemsQuery(filters: InventoryFilters) {
  return queryOptions({
    queryKey: ["inventory", "items", filters] as const,
    queryFn: async ({ signal }) =>
      itemList.parse(
        await api.get<unknown>(ITEMS_PATH, {
          signal,
          query: { ...apiFilters(filters), page: filters.page > 1 ? filters.page : undefined },
        }),
      ),
    placeholderData: keepPreviousData,
    staleTime: STALE_TIME.admin,
  });
}

/** Quantos itens ativos existem, para o resumo da tela: só interessa o total, então pede uma linha. */
export function activeItemsCountQuery() {
  return queryOptions({
    queryKey: ["inventory", "items", "count"] as const,
    queryFn: async ({ signal }) =>
      itemList.parse(await api.get<unknown>(ITEMS_PATH, { signal, query: { per_page: 1 } })).meta
        .total,
    staleTime: STALE_TIME.admin,
  });
}

/* ---- resumo ---- */

const summaryEnvelope = schema(object({ data: object({ below_minimum_count: number }) }));

export const inventorySummaryKey = ["inventory", "summary"] as const;

/** Os números do almoxarifado no início do painel (BR-099). */
export function inventorySummaryQuery() {
  return queryOptions({
    queryKey: inventorySummaryKey,
    queryFn: async ({ signal }) =>
      summaryEnvelope.parse(await api.get<unknown>("/api/admin/inventory/summary", { signal }))
        .data,
    staleTime: STALE_TIME.admin,
  });
}

/* ---- item ---- */

const itemEnvelope = schema(object({ data: itemDetail }));

const parseItem = (response: unknown): InventoryItem => itemEnvelope.parse(response).data;

export const inventoryItemKey = (id: number) => ["inventory", "item", id] as const;

export function inventoryItemQuery(id: number) {
  return queryOptions({
    queryKey: inventoryItemKey(id),
    queryFn: async ({ signal }) =>
      parseItem(await api.get<unknown>(`${ITEMS_PATH}/${id}`, { signal })),
    staleTime: STALE_TIME.admin,
  });
}

/** Os dados do item que o formulário grava. A quantidade não está aqui: só muda por movimentação (BR-091). */
export interface InventoryItemInput {
  name: string;
  category: InventoryCategory;
  kind: InventoryItemKind;
  unit: InventoryUnit;
  location: string | null;
  minimum_quantity: number | null;
  conservation_state: ConservationState | null;
  notes: string | null;
}

export async function createInventoryItem(
  input: InventoryItemInput & { initial_quantity: number },
): Promise<InventoryItem> {
  return parseItem(await api.post<unknown>(ITEMS_PATH, input));
}

export async function updateInventoryItem(
  id: number,
  input: InventoryItemInput & { version: number },
): Promise<InventoryItem> {
  return parseItem(await api.patch<unknown>(`${ITEMS_PATH}/${id}`, input));
}

export async function setInventoryItemActive(id: number, active: boolean): Promise<InventoryItem> {
  const action = active ? "reactivate" : "deactivate";
  return parseItem(await api.post<unknown>(`${ITEMS_PATH}/${id}/${action}`));
}

/** Apaga um item cadastrado por engano; com entrada, saída ou ajuste, a API recusa (BR-102). */
export async function deleteInventoryItem(id: number): Promise<void> {
  await api.delete<unknown>(`${ITEMS_PATH}/${id}`);
}

/* ---- movimentações ---- */

/** Um valor que um campo do item tinha ou passou a ter, cru (a tela traduz os códigos). */
export type FieldValue = string | number | null;

export const HISTORY_FIELDS = [
  "name",
  "category",
  "kind",
  "unit",
  "location",
  "minimum_quantity",
  "conservation_state",
  "notes",
] as const;
export type HistoryField = (typeof HISTORY_FIELDS)[number];

const fieldValue: Parser<FieldValue> = (value, path) =>
  typeof value === "number" ? number(value, path) : (nullish(string)(value, path) ?? null);

const fieldChange = object({ before: fieldValue, after: fieldValue });

export type FieldChanges = Partial<Record<HistoryField, ReturnType<typeof fieldChange>>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const record: Parser<Record<string, unknown>> = (value, path = "") => {
  if (!isRecord(value)) throw new Error(`${path || "valor"}: esperado objeto`);
  return value;
};

/** `{campo: {before, after}}`, só com os campos que mudaram; campo desconhecido é ignorado. */
const fieldChanges: Parser<FieldChanges> = (value, path = "") => {
  const source = record(value, path);
  const result: FieldChanges = {};
  for (const field of HISTORY_FIELDS) {
    if (source[field] !== undefined) {
      result[field] = fieldChange(source[field], `${path}.${field}`);
    }
  }
  return result;
};

const historyEntryShape = {
  id: number,
  kind: oneOf(INVENTORY_HISTORY_KINDS),
  quantity_delta: nullish(number),
  balance_before: nullish(number),
  balance_after: nullish(number),
  note: nullish(string),
  changes: nullish(fieldChanges),
  actor: author,
  created_at: string,
};

const historyEntry = object(historyEntryShape);

export type InventoryHistoryEntry = ReturnType<typeof historyEntry>;

/** Entrada e saída dizem quanto; o ajuste diz quanto foi contado e por quê (BR-092, BR-094). */
export type MovementInput =
  | { type: "ENTRADA" | "SAIDA"; quantity: number; note: string | null }
  | { type: "AJUSTE"; counted_quantity: number; note: string };

const movementEnvelope = schema(
  object({ data: object({ entry: historyEntry, item: itemDetail }) }),
);

export async function recordMovement(
  id: number,
  input: MovementInput,
): Promise<{ entry: InventoryHistoryEntry; item: InventoryItem }> {
  return movementEnvelope.parse(await api.post<unknown>(`${ITEMS_PATH}/${id}/movements`, input))
    .data;
}

/* ---- histórico ---- */

const historyPage = schema(
  object({
    data: array(historyEntry),
    meta: object({ page: number, per_page: number, total: number, last_page: number }),
  }),
);

export const inventoryHistoryKey = (id: number) => ["inventory", "history", id] as const;

/** O histórico do item, da ocorrência mais recente para a mais antiga, uma página por vez. */
export function inventoryHistoryQuery(id: number, page: number) {
  return queryOptions({
    queryKey: [...inventoryHistoryKey(id), page] as const,
    queryFn: async ({ signal }) =>
      historyPage.parse(
        await api.get<unknown>(`${ITEMS_PATH}/${id}/history`, {
          signal,
          query: { page: page > 1 ? page : undefined },
        }),
      ),
    placeholderData: keepPreviousData,
    staleTime: STALE_TIME.admin,
  });
}

/** A página do histórico mora no endereço do item (`?pagina=2`), como nas outras listas. */
export const historyPageFromParams = (params: URLSearchParams): number =>
  positive(params.get("pagina")) ?? 1;

export const itemPath = (id: number, historyPageNumber = 1): string =>
  `/admin/almoxarifado/${id}${historyPageNumber > 1 ? `?pagina=${historyPageNumber}` : ""}`;

/* ---- movimentações de todos os itens ---- */

/** Os tipos que mudam a quantidade, na ordem do filtro (o saldo inicial é a primeira entrada de um item). */
export const MOVEMENT_LIST_KINDS = ["SALDO_INICIAL", "ENTRADA", "SAIDA", "AJUSTE"] as const;
export type MovementListKind = (typeof MOVEMENT_LIST_KINDS)[number];

export interface MovementFilters {
  /** `AAAA-MM-DD`, dia de Brasília; vazio = sem limite. */
  from: string;
  to: string;
  kind: MovementListKind | null;
  itemId: number | null;
  actorId: number | null;
  page: number;
}

export const NO_MOVEMENT_FILTERS: MovementFilters = {
  from: "",
  to: "",
  kind: null,
  itemId: null,
  actorId: null,
  page: 1,
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function positive(value: string | null): number | null {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export function movementFiltersFromParams(params: URLSearchParams): MovementFilters {
  const day = (name: string) => {
    const value = params.get(name) ?? "";
    return DAY.test(value) && !Number.isNaN(Date.parse(value)) ? value : "";
  };

  return {
    from: day("de"),
    to: day("ate"),
    kind: pick(MOVEMENT_LIST_KINDS, params.get("tipo")),
    itemId: positive(params.get("item")),
    actorId: positive(params.get("autor")),
    page: positive(params.get("pagina")) ?? 1,
  };
}

export function paramsFromMovementFilters(filters: MovementFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.from !== "") params.set("de", filters.from);
  if (filters.to !== "") params.set("ate", filters.to);
  if (filters.kind !== null) params.set("tipo", filters.kind);
  if (filters.itemId !== null) params.set("item", String(filters.itemId));
  if (filters.actorId !== null) params.set("autor", String(filters.actorId));
  if (filters.page > 1) params.set("pagina", String(filters.page));
  return params;
}

export function movementsPath(filters: Partial<MovementFilters> = {}): string {
  const query = paramsFromMovementFilters({ ...NO_MOVEMENT_FILTERS, ...filters }).toString();
  const path = "/admin/almoxarifado/movimentacoes";
  return query === "" ? path : `${path}?${query}`;
}

/** O último dia antes do primeiro: a API recusaria, então a tela nem pede. */
export const isInvertedPeriod = ({ from, to }: MovementFilters): boolean =>
  from !== "" && to !== "" && to < from;

const listedMovement = object({
  ...historyEntryShape,
  kind: oneOf(MOVEMENT_LIST_KINDS),
  item: object({ id: number, name: string, unit: oneOf(INVENTORY_UNITS) }),
});

export type ListedMovement = ReturnType<typeof listedMovement>;

const movementList = schema(
  object({
    data: array(listedMovement),
    meta: object({
      page: number,
      per_page: number,
      total: number,
      last_page: number,
      actors: array(author),
    }),
  }),
);

export function inventoryMovementsQuery(filters: MovementFilters) {
  return queryOptions({
    queryKey: ["inventory", "movements", filters] as const,
    queryFn: async ({ signal }) =>
      movementList.parse(
        await api.get<unknown>("/api/admin/inventory/movements", {
          signal,
          query: {
            from: filters.from || undefined,
            to: filters.to || undefined,
            type: filters.kind ?? undefined,
            item_id: filters.itemId ?? undefined,
            actor_id: filters.actorId ?? undefined,
            page: filters.page > 1 ? filters.page : undefined,
          },
        }),
      ),
    placeholderData: keepPreviousData,
    staleTime: STALE_TIME.admin,
  });
}

/** Quantas movimentações houve desde um dia (`AAAA-MM-DD`), para o resumo da tela. */
export function movementsCountQuery(from: string) {
  return queryOptions({
    queryKey: ["inventory", "movements", "count", from] as const,
    queryFn: async ({ signal }) =>
      movementList.parse(
        await api.get<unknown>("/api/admin/inventory/movements", {
          signal,
          query: { from, per_page: 1 },
        }),
      ).meta.total,
    staleTime: STALE_TIME.admin,
  });
}

/* ---- relatório de consumo ---- */

export interface ConsumptionFilters {
  /** `null`: o ano atual, que o servidor decide. */
  year: number | null;
  /** De 1 a 12, em ordem; vazio = o ano inteiro. */
  months: number[];
  category: InventoryCategory | null;
  kind: InventoryItemKind | null;
}

export function consumptionFiltersFromParams(params: URLSearchParams): ConsumptionFilters {
  const year = Number(params.get("ano"));
  const asked = (params.get("meses") ?? "").split(",").map(Number);

  return {
    year: Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : null,
    months: MONTHS.filter((month) => asked.includes(month)),
    category: pick(INVENTORY_CATEGORIES, params.get("categoria")),
    kind: pick(INVENTORY_ITEM_KINDS, params.get("tipo")),
  };
}

export function paramsFromConsumptionFilters(filters: ConsumptionFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.year !== null) params.set("ano", String(filters.year));
  if (filters.months.length > 0) {
    params.set("meses", [...filters.months].sort((a, b) => a - b).join(","));
  }
  if (filters.category !== null) params.set("categoria", filters.category);
  if (filters.kind !== null) params.set("tipo", filters.kind);
  return params;
}

const consumptionRow = object({
  item: object({
    id: number,
    name: string,
    category: oneOf(INVENTORY_CATEGORIES),
    kind: oneOf(INVENTORY_ITEM_KINDS),
    unit: oneOf(INVENTORY_UNITS),
    is_active: boolean,
  }),
  by_month: array(object({ month: number, quantity: number })),
  total: number,
  withdrawals: number,
});

const consumptionReport = schema(
  object({
    data: array(consumptionRow),
    meta: object({
      year: number,
      months: array(number),
      whole_year: boolean,
      years: array(number),
      withdrawals: number,
    }),
  }),
);

export type ConsumptionRow = ReturnType<typeof consumptionRow>;
export type ConsumptionReport = ReturnType<typeof consumptionReport.parse>;

const CONSUMPTION_PATH = "/api/admin/inventory/consumption";

function consumptionApiFilters(filters: ConsumptionFilters) {
  return {
    year: filters.year ?? undefined,
    months: filters.months.length > 0 ? filters.months : undefined,
    category: filters.category ?? undefined,
    kind: filters.kind ?? undefined,
  };
}

/** Quanto se usou de cada item no período (BR-101), sem paginar. */
export function consumptionQuery(filters: ConsumptionFilters) {
  return queryOptions({
    queryKey: ["inventory", "consumption", filters] as const,
    queryFn: async ({ signal }) =>
      consumptionReport.parse(
        await api.get<unknown>(CONSUMPTION_PATH, {
          signal,
          query: consumptionApiFilters(filters),
        }),
      ),
    placeholderData: keepPreviousData,
    staleTime: STALE_TIME.admin,
  });
}

/** A planilha do relatório, com os filtros da tela (FR-027). */
export function downloadConsumptionCsv(filters: ConsumptionFilters) {
  return downloadFile(`${CONSUMPTION_PATH}/export.csv`, { query: consumptionApiFilters(filters) });
}
