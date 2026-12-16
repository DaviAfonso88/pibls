import { describe, expect, it } from "vitest";
import { ApiError } from "~/shared/http/errors";
import {
  companionLimit,
  displayPixKey,
  emptyPartyDraft,
  fitToAvailability,
  formatMoney,
  itemText,
  nothingLeft,
  partyErrors,
  partyPayload,
  partyReminderText,
  peopleFull,
  pixTotal,
  whatsappToPhone,
  type PartyDraft,
} from "../party";
import {
  centsToMoneyText,
  parseMoneyCents,
  partyConfigInput,
  partyItemsInput,
  partySettingsOf,
  withPartyFieldNames,
} from "../party-admin";
import { partyMessages } from "../party-messages";
import type { PublicParty } from "../public-api";

/*
 * A confraternização sem tela (ADR-031): a conferência com as frases do servidor (BR-103, BR-105), o corpo do envio, o
 * ajuste depois da falta (BR-104), o lembrete do WhatsApp e a conversão das regras do painel.
 */

const rules = partyMessages.rules;

function party(overrides: Partial<PublicParty> = {}): PublicParty {
  return {
    accepts_pix: true,
    pix_amount_cents: 4000,
    pix_per_person: false,
    pix_slots: 10,
    pix_slots_left: 9,
    accepts_no_contribution: true,
    age_bands: ["JOVEM", "ADULTO"],
    max_companions: 2,
    people_left: null,
    items: [
      { id: 1, name: "Refrigerante 2 L", category: "BEBIDA", remaining: 8 },
      { id: 2, name: "Carne (1 kg)", category: "COMIDA", remaining: 2 },
    ],
    ...overrides,
  };
}

function draft(overrides: Partial<PartyDraft> = {}): PartyDraft {
  return {
    age_band: "JOVEM",
    participant_type: "MEMBRO",
    invited_by: "",
    observation: "NORMAL",
    contribution: "ITENS",
    items: { 1: 2 },
    companions: [],
    ...overrides,
  };
}

describe("conferência antes do envio", () => {
  it("BR-103 pede faixa etária, membro ou convidado, quem convidou e o tipo de contribuição", () => {
    const errors = partyErrors(
      draft({ age_band: "", participant_type: "", contribution: "" }),
      party(),
    );
    expect(errors).toEqual({
      age_band: rules.ageBand,
      participant_type: rules.participantType,
      contribution: rules.contribution,
    });

    expect(
      partyErrors(draft({ participant_type: "CONVIDADO", invited_by: "  " }), party()),
    ).toEqual({
      invited_by: rules.invitedBy,
    });
  });

  it("BR-103 quem leva itens escolhe ao menos um; quem não consegue contribuir não escolhe nada", () => {
    expect(partyErrors(draft({ items: {} }), party())).toEqual({ items: rules.items });
    expect(partyErrors(draft({ contribution: "PIX", items: {} }), party())).toEqual({});
    expect(
      partyErrors(draft({ observation: "NAO_CONSIGO", contribution: "", items: {} }), party()),
    ).toEqual({});
  });

  it("BR-105 cada acompanhante tem nome e faixa etária, sem nomes repetidos e até o máximo", () => {
    const errors = partyErrors(
      draft({
        companions: [
          { uid: 1, name: "", age_band: "" },
          { uid: 2, name: "Bia Souza", age_band: "ADULTO" },
          { uid: 3, name: "bia  souza", age_band: "ADULTO" },
        ],
      }),
      party(),
    );
    expect(errors).toMatchObject({
      "companions.0.name": rules.companionName,
      "companions.0.age_band": rules.ageBand,
      companions: rules.companionsMax(2),
    });
    expect(
      partyErrors(
        draft({
          companions: [
            { uid: 1, name: "Bia Souza", age_band: "ADULTO" },
            { uid: 2, name: "Bía Souza", age_band: "ADULTO" },
          ],
        }),
        party(),
      ).companions,
    ).toBe(rules.companionsRepeated);
  });
});

describe("corpo do envio", () => {
  it("leva os itens e os acompanhantes, com os nomes sem espaço sobrando", () => {
    expect(
      partyPayload(
        draft({
          participant_type: "CONVIDADO",
          invited_by: "  Pr. João  ",
          contribution: "AMBOS",
          items: { 1: 2, 2: 1 },
          companions: [{ uid: 1, name: " Bia  Souza ", age_band: "ADULTO" }],
        }),
      ),
    ).toEqual({
      age_band: "JOVEM",
      participant_type: "CONVIDADO",
      invited_by: "Pr. João",
      observation: "NORMAL",
      contribution: "AMBOS",
      items: [
        { item_id: 1, quantity: 2 },
        { item_id: 2, quantity: 1 },
      ],
      companions: [{ name: "Bia Souza", age_band: "ADULTO" }],
    });
  });

  it("não manda itens no Pix nem contribuição em quem não consegue contribuir", () => {
    expect(partyPayload(draft({ contribution: "PIX" })).items).toEqual([]);
    const none = partyPayload(draft({ observation: "NAO_CONSIGO" }));
    expect(none.items).toEqual([]);
    expect(none).not.toHaveProperty("contribution");
  });

  it("sem Pix, a escolha começa em levar itens", () => {
    expect(emptyPartyDraft({ accepts_pix: false }).contribution).toBe("ITENS");
    expect(emptyPartyDraft({ accepts_pix: true }).contribution).toBe("");
  });
});

describe("disponibilidade", () => {
  it("BR-104 depois da falta, ajusta as unidades, tira o que acabou e troca o Pix esgotado", () => {
    const fitted = fitToAvailability(
      draft({ contribution: "AMBOS", items: { 1: 5, 2: 2 } }),
      party({
        pix_slots_left: 0,
        items: [
          { id: 1, name: "Refrigerante 2 L", category: "BEBIDA", remaining: 3 },
          { id: 2, name: "Carne (1 kg)", category: "COMIDA", remaining: 0 },
        ],
      }),
    );
    expect(fitted.items).toEqual({ 1: 3 });
    expect(fitted.contribution).toBe("ITENS");
    expect(
      fitToAvailability(draft({ contribution: "PIX" }), party({ pix_slots_left: 0 })).contribution,
    ).toBe("");
  });

  it("os acompanhantes cabem nas vagas de pessoas que restam", () => {
    expect(companionLimit(party({ max_companions: 5, people_left: null }))).toBe(5);
    expect(companionLimit(party({ max_companions: 5, people_left: 3 }))).toBe(2);
    expect(companionLimit(party({ max_companions: 5, people_left: 0 }))).toBe(0);
    expect(peopleFull(party({ people_left: 0 }))).toBe(true);
    expect(peopleFull(party({ people_left: null }))).toBe(false);
  });

  it("sem itens, sem vagas de Pix e sem 'não consigo', não há como se inscrever", () => {
    const empty = party({
      accepts_no_contribution: false,
      pix_slots_left: 0,
      items: [{ id: 1, name: "Gelo", category: "OUTROS", remaining: 0 }],
    });
    expect(nothingLeft(empty)).toBe(true);
    expect(nothingLeft({ ...empty, accepts_no_contribution: true })).toBe(false);
    expect(nothingLeft({ ...empty, pix_slots_left: 1 })).toBe(false);
  });

  it("o Pix por pessoa multiplica o valor", () => {
    expect(pixTotal({ pix_amount_cents: 4000, pix_per_person: true }, 3)).toBe(12000);
    expect(pixTotal({ pix_amount_cents: 4000, pix_per_person: false }, 3)).toBe(4000);
  });
});

describe("textos", () => {
  it("formata itens, dinheiro e a chave Pix", () => {
    expect(itemText({ name: "Carvão", quantity: 1 })).toBe("Carvão");
    expect(itemText({ name: "Carvão", quantity: 3 })).toBe("3× Carvão");
    expect(formatMoney(4000)).toMatch(/^R\$\s40,00$/);
    expect(displayPixKey("20969119000184")).toBe("20.969.119/0001-84");
    expect(displayPixKey("pix@igreja.org")).toBe("pix@igreja.org");
  });

  it("monta o lembrete da própria pessoa e o da equipe, e o link do WhatsApp com o telefone dela", () => {
    const base = {
      name: "Ana Souza",
      number: 845,
      event: "Festa de fim de ano",
      when: "sábado, 12 de dezembro, 19h",
      location: "Salão social",
      commitment: {
        items: [{ name: "Refrigerante 2 L", quantity: 2 }],
        pixCents: 4000,
        companions: ["Bia Souza"],
      },
      pixKey: "20.969.119/0001-84",
    };
    const own = partyReminderText({ ...base, from: "own" });
    expect(own).toContain("Lembrete da minha inscrição em *Festa de fim de ano* (nº 845).");
    expect(own).toContain("*Fiquei de levar:*\n• 2× Refrigerante 2 L");
    expect(own).toContain("Pix: 20.969.119/0001-84");
    expect(own).toContain("*Acompanhantes:* Bia Souza");
    expect(own).toContain("Onde: Salão social");
    expect(own).not.toContain("Esperamos você!");

    const team = partyReminderText({ ...base, from: "team", pixKey: null });
    expect(team).toMatch(/^Oi, Ana! Aqui é da PIB Lagoa Santa\./);
    expect(team).toContain("*Você ficou de levar:*");
    expect(team).not.toContain("Pix:");
    expect(team.endsWith("Esperamos você!")).toBe(true);

    expect(whatsappToPhone("(31) 99999-8888", "Oi")).toBe("https://wa.me/5531999998888?text=Oi");
    expect(whatsappToPhone("123", "Oi")).toBeNull();
  });
});

describe("regras no painel", () => {
  it("lê e escreve o valor do Pix em reais", () => {
    expect(parseMoneyCents("40")).toBe(4000);
    expect(parseMoneyCents("40,5")).toBe(4050);
    expect(parseMoneyCents("R$ 1.234,56")).toBe(123456);
    expect(parseMoneyCents("12.5")).toBe(1250);
    expect(parseMoneyCents("abc")).toBeNull();
    expect(parseMoneyCents("")).toBeNull();
    expect(centsToMoneyText(4000)).toBe("40,00");
  });

  it("converte as regras e os itens para a API, e os padrões quando o evento ainda não é confraternização", () => {
    const settings = partySettingsOf({ party_config: null });
    expect(settings).toMatchObject({ accepts_pix: true, pix_amount: "40,00", pix_slots: "10" });
    expect(partyConfigInput({ ...settings, max_people: "80", pix_amount: "30" })).toMatchObject({
      pix_amount_cents: 3000,
      pix_slots: 10,
      max_people: 80,
      age_bands: ["CRIANCA", "ADOLESCENTE", "JOVEM", "ADULTO"],
    });
    expect(
      partyItemsInput([
        { uid: "a", id: 4, name: " Gelo ", category: "OUTROS", quantity: "3", used: 1 },
        { uid: "b", id: null, name: "Pão", category: "COMIDA", quantity: "10", used: 0 },
      ]),
    ).toEqual([
      { id: 4, name: "Gelo", category: "OUTROS", quantity: 3 },
      { name: "Pão", category: "COMIDA", quantity: 10 },
    ]);
  });

  it("os erros do servidor caem nos campos da tela", () => {
    const error = withPartyFieldNames(
      new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Confira os campos.",
        details: [
          { field: "party_config.pix_amount_cents", code: "x", message: "Valor" },
          { field: "party_config.max_people", code: "x", message: "Pessoas" },
          { field: "party_items.0.name", code: "x", message: "Nome" },
        ],
      }),
    );
    expect(error instanceof ApiError ? error.details.map((detail) => detail.field) : []).toEqual([
      "party.pix_amount",
      "party.max_people",
      "party_items.0.name",
    ]);
  });
});
