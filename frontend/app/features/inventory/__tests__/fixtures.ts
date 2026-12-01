/** Respostas da API do almoxarifado usadas nos testes das telas. Tudo fictício. */

export interface ItemFixture {
  id: number;
  name: string;
  category: string;
  kind: string;
  unit: string;
  quantity: number;
  minimum_quantity: number | null;
  location: string | null;
  is_active: boolean;
  needs_restock: boolean;
  conservation_state: string | null;
  notes: string | null;
  version: number;
  last_movement_at: string | null;
  created_by: { id: number; name: string; is_active: boolean };
  created_at: string;
  updated_by: { id: number; name: string; is_active: boolean };
  updated_at: string;
}

const AUTHOR = { id: 7, name: "Alice Almoxarife", is_active: true };

export function itemFixture(overrides: Partial<ItemFixture> = {}): ItemFixture {
  return {
    id: 1,
    name: "Copo plástico 200 ml",
    category: "DESCARTAVEIS",
    kind: "CONSUMO",
    unit: "PACOTE",
    quantity: 30,
    minimum_quantity: 10,
    location: "Despensa da cozinha",
    is_active: true,
    needs_restock: false,
    conservation_state: null,
    notes: null,
    version: 1,
    last_movement_at: "2026-11-20T13:00:00Z",
    created_by: AUTHOR,
    created_at: "2026-11-20T13:00:00Z",
    updated_by: AUTHOR,
    updated_at: "2026-11-20T13:00:00Z",
    ...overrides,
  };
}

export function listEnvelope(
  items: ItemFixture[],
  meta: Partial<{ page: number; total: number; last_page: number; locations: string[] }> = {},
) {
  return {
    data: items,
    meta: {
      page: 1,
      per_page: 25,
      total: items.length,
      last_page: 1,
      locations: ["Despensa da cozinha", "Salão social"],
      ...meta,
    },
  };
}

export interface HistoryEntryFixture {
  id: number;
  kind: string;
  quantity_delta: number | null;
  balance_before: number | null;
  balance_after: number | null;
  note: string | null;
  changes: Record<string, { before: unknown; after: unknown }> | null;
  actor: { id: number; name: string; is_active: boolean };
  created_at: string;
}

export function historyEntryFixture(
  overrides: Partial<HistoryEntryFixture> = {},
): HistoryEntryFixture {
  return {
    id: 1,
    kind: "CADASTRO",
    quantity_delta: null,
    balance_before: null,
    balance_after: null,
    note: null,
    changes: null,
    actor: AUTHOR,
    created_at: "2026-11-20T13:00:00Z",
    ...overrides,
  };
}

export function historyEnvelope(
  entries: HistoryEntryFixture[],
  meta: Partial<{ page: number; total: number; last_page: number }> = {},
) {
  return {
    data: entries,
    meta: { page: 1, per_page: 25, total: entries.length, last_page: 1, ...meta },
  };
}

export interface MovementFixture extends HistoryEntryFixture {
  item: { id: number; name: string; unit: string };
}

export function movementFixture(overrides: Partial<MovementFixture> = {}): MovementFixture {
  return {
    ...historyEntryFixture({
      kind: "ENTRADA",
      quantity_delta: 2,
      balance_before: 28,
      balance_after: 30,
    }),
    item: { id: 1, name: "Copo plástico 200 ml", unit: "PACOTE" },
    ...overrides,
  };
}

export function movementEnvelopeList(
  movements: MovementFixture[],
  actors: { id: number; name: string; is_active: boolean }[],
  lastPage = 1,
) {
  return {
    data: movements,
    meta: { page: 1, per_page: 25, total: movements.length, last_page: lastPage, actors },
  };
}

export interface ConsumptionRowFixture {
  item: Pick<ItemFixture, "id" | "name" | "category" | "kind" | "unit" | "is_active">;
  by_month: { month: number; quantity: number }[];
  total: number;
  withdrawals: number;
}

export function consumptionRowFixture(
  overrides: Partial<ConsumptionRowFixture> = {},
): ConsumptionRowFixture {
  return {
    item: {
      id: 1,
      name: "Copo plástico 200 ml",
      category: "DESCARTAVEIS",
      kind: "CONSUMO",
      unit: "PACOTE",
      is_active: true,
    },
    by_month: [
      { month: 10, quantity: 5 },
      { month: 11, quantity: 7 },
    ],
    total: 12,
    withdrawals: 2,
    ...overrides,
  };
}

export function consumptionEnvelope(
  rows: ConsumptionRowFixture[],
  period: { year: number; months: number[]; whole_year: boolean },
) {
  return {
    data: rows,
    meta: {
      ...period,
      years: [2026, 2025],
      withdrawals: rows.reduce((sum, row) => sum + row.withdrawals, 0),
    },
  };
}
