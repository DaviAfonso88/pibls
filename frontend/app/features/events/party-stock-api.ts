import { queryOptions } from "@tanstack/react-query";
import { api } from "~/shared/http/client";
import {
  array,
  boolean,
  nullish,
  number,
  object,
  oneOf,
  schema,
  string,
} from "~/shared/http/parsers";
import { PARTY_CATEGORIES } from "./api-shared";

/*
 * O estoque da confraternização no painel (ADR-031): `GET /api/admin/events/{id}/party-stock` (quem lê os inscritos) e
 * "Reabastecer" em `POST /api/admin/events/{id}/party-items/{itemId}/stock` (quem altera o evento). Traz nomes e
 * telefones: a resposta é `no-store` e não fica em rascunho nenhum.
 */

/** Quem escolheu um item (ou o Pix): a inscrição, o nome, o telefone (E.164) e as unidades. */
const choiceParser = object({
  registration_id: number,
  name: string,
  phone: nullish(string),
  quantity: number,
});

const stockParser = object({
  can_manage: boolean,
  items: array(
    object({
      id: number,
      name: string,
      category: oneOf(PARTY_CATEGORIES),
      quantity: number,
      used: number,
      remaining: number,
      /** Escolhido além do total (o total foi reduzido depois das escolhas). */
      excess: number,
      choices: array(choiceParser),
    }),
  ),
  pix: object({
    enabled: boolean,
    amount_cents: number,
    per_person: boolean,
    slots: number,
    used: number,
    remaining: number,
    excess: number,
    choices: array(
      object({
        registration_id: number,
        name: string,
        phone: nullish(string),
        quantity: number,
        pix_cents: nullish(number),
      }),
    ),
  }),
  people: object({
    count: number,
    /** Nulo = sem limite. */
    limit: nullish(number),
    registrations: number,
  }),
  registrations: array(
    object({
      registration_id: number,
      name: string,
      phone: nullish(string),
      people: number,
      items: array(object({ id: number, name: string, quantity: number })),
      pix_cents: nullish(number),
    }),
  ),
});

export type PartyStock = ReturnType<typeof stockParser>;
export type PartyStockItem = PartyStock["items"][number];
export type PartyStockRegistration = PartyStock["registrations"][number];

const stockEnvelope = schema(object({ data: stockParser }));
const adjustedEnvelope = schema(
  object({
    data: object({ id: number, name: string, quantity: number, used: number, remaining: number }),
  }),
);

export function partyStockQuery(eventId: number) {
  return queryOptions({
    queryKey: ["admin", "events", "stock", eventId] as const,
    queryFn: async ({ signal }) =>
      stockEnvelope.parse(
        await api.get<unknown>(`/api/admin/events/${eventId}/party-stock`, { signal }),
      ).data,
    // O estoque muda a cada inscrição: sempre pede de novo ao voltar para a tela
    staleTime: 0,
  });
}

export type StockOperation = "ADD" | "REMOVE";

/** Acrescenta unidades ao total do item ou retira as que ninguém escolheu (BR-106). */
export async function adjustPartyStock(
  eventId: number,
  itemId: number,
  operation: StockOperation,
  units: number,
) {
  return adjustedEnvelope.parse(
    await api.post<unknown>(`/api/admin/events/${eventId}/party-items/${itemId}/stock`, {
      operation,
      units,
    }),
  ).data;
}
