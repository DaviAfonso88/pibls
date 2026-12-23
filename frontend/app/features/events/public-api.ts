import { keepPreviousData, queryOptions } from "@tanstack/react-query";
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
import { STALE_TIME } from "~/shared/lib/query-client";
import {
  AGE_BANDS,
  EVENT_STATES,
  FORM_MODELS,
  PARTY_CATEGORIES,
  formFieldParser,
  pageMeta,
} from "./api-shared";

/** De quanto em quanto tempo a página do evento pergunta de novo quantas vagas restam (só com a página visível). */
export const SPOTS_REFRESH_MS = 30_000;

/** `EventRegistrationInfo`: o estado derivado, o prazo e as vagas (`spots_left` nulo = ilimitadas). */
const registrationInfo = object({
  state: oneOf(EVENT_STATES),
  deadline: nullish(string),
  spots_total: nullish(number),
  spots_left: nullish(number),
});

/** `EventSummary` (contracts/openapi.yaml): o evento como aparece na lista. */
const summaryParser = object({
  id: number,
  slug: string,
  title: string,
  excerpt: string,
  ministry: nullish(object({ id: number, name: string })),
  starts_at: string,
  ends_at: nullish(string),
  location: string,
  banner_small_url: nullish(string),
  registration: registrationInfo,
});

export type PublicEventSummary = ReturnType<typeof summaryParser>;

/** `EventPublicDetail`: o resumo mais a descrição (HTML sanitizado pelo servidor), o banner grande e o formulário. */
const detailParser = object({
  id: number,
  slug: string,
  title: string,
  excerpt: string,
  ministry: nullish(object({ id: number, name: string })),
  starts_at: string,
  ends_at: nullish(string),
  location: string,
  banner_small_url: nullish(string),
  registration: registrationInfo,
  description: string,
  banner_url: nullish(string),
  has_minors: boolean,
  asks_participant_name: boolean,
  asks_phone: boolean,
  asks_email: boolean,
  form_schema: array(formFieldParser),
  /** Ausente nas respostas de antes da confraternização (ADR-031): vale como `PADRAO`. */
  form_model: nullish(oneOf(FORM_MODELS)),
  party: nullish(
    object({
      accepts_pix: boolean,
      pix_amount_cents: number,
      pix_per_person: boolean,
      pix_slots: number,
      pix_slots_left: number,
      accepts_no_contribution: boolean,
      age_bands: array(oneOf(AGE_BANDS)),
      /** Falso = o formulário não pergunta a idade (ADR-032). */
      asks_age_band: boolean,
      max_companions: number,
      accepts_family: boolean,
      /** Nulo = sem limite de pessoas. */
      people_left: nullish(number),
      items: array(
        object({ id: number, name: string, category: oneOf(PARTY_CATEGORIES), remaining: number }),
      ),
    }),
  ),
});

export type PublicEvent = ReturnType<typeof detailParser>;
export type PublicParty = NonNullable<PublicEvent["party"]>;

const eventsEnvelope = schema(object({ data: array(summaryParser), meta: pageMeta }));
const eventEnvelope = schema(object({ data: detailParser }));

/** Os eventos publicados: os próximos primeiro e, com `include_past`, os que já aconteceram em seguida. */
export function publicEventsQuery(page: number) {
  return queryOptions({
    queryKey: ["public", "events", "list", page] as const,
    queryFn: async ({ signal }) =>
      eventsEnvelope.parse(
        await api.get<unknown>("/api/public/events", {
          query: { include_past: 1, page: page > 1 ? page : undefined },
          signal,
        }),
      ),
    staleTime: STALE_TIME.list,
    placeholderData: keepPreviousData,
  });
}

/**
 * Um evento pelo endereço. As vagas mudam a cada inscrição: enquanto a página está visível a consulta se repete a cada
 * 30 s (o TanStack Query pausa o relógio com a aba em segundo plano). Evento que não existe, que é rascunho ou com a flag
 * desligada responde 404, e a página mostra "Evento não encontrado".
 */
export function publicEventQuery(slug: string) {
  return queryOptions({
    queryKey: ["public", "events", "item", slug] as const,
    queryFn: async ({ signal }) =>
      eventEnvelope.parse(
        await api.get<unknown>(`/api/public/events/${encodeURIComponent(slug)}`, { signal }),
      ).data,
    staleTime: STALE_TIME.detail,
    refetchInterval: SPOTS_REFRESH_MS,
    refetchIntervalInBackground: false,
  });
}

/** O corpo do envio, como a API espera (`RegistrationInput`). Nome e telefone só vão quando o evento os pede. */
export interface RegistrationPayload {
  participant_name?: string;
  phone?: string;
  email?: string;
  guardian_name?: string;
  guardian_phone?: string;
  guardian_consent?: boolean;
  answers: Record<string, unknown>;
  consent: boolean;
  health_consent?: boolean;
  /** Só na confraternização (ADR-031): a escolha da pessoa. */
  party?: PartyPayload;
  website: string;
}

/** A escolha da confraternização, como a API espera (`RegistrationInput.party`). */
export interface PartyPayload {
  /** Só quando o evento pede a faixa etária. */
  age_band?: string;
  participant_type: string;
  invited_by?: string;
  observation: "NORMAL" | "NAO_CONSIGO";
  contribution?: string;
  items: { item_id: number; quantity: number }[];
  companions: { name: string; age_band?: string }[];
  /** Inscrição por família (BR-110): quantas pessoas vão, contando quem se inscreve. */
  family_size?: number;
}

/**
 * `RegistrationReceipt`. O honeypot devolve só `{received: true}`, então nada aqui é obrigatório: a tela completa o
 * resumo com o que ela já sabe.
 */
const receiptEnvelope = schema(
  object({
    data: object({
      id: nullish(number),
      event_title: nullish(string),
      participant_name: nullish(string),
      starts_at: nullish(string),
      confirmation_email_queued: nullish(boolean),
      /** Só na confraternização: o que a pessoa vai levar, o Pix e os acompanhantes ou a família, para a tela de confirmação. */
      party: nullish(
        object({
          items: array(object({ name: string, quantity: number })),
          pix_cents: nullish(number),
          companions: array(string),
          family_size: nullish(number),
        }),
      ),
    }),
  }),
);

export type RegistrationReceipt = ReturnType<typeof receiptEnvelope.parse>["data"];

/** `POST /api/public/events/{slug}/register`: o cliente HTTP cuida do CSRF e do `X-Request-Id`. */
export async function registerForEvent(
  slug: string,
  payload: RegistrationPayload,
  signal?: AbortSignal,
): Promise<RegistrationReceipt> {
  const body = await api.post<unknown>(
    `/api/public/events/${encodeURIComponent(slug)}/register`,
    payload,
    { signal },
  );

  return receiptEnvelope.parse(body).data;
}
