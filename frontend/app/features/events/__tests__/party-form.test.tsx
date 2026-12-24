import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { expectNoA11yViolations } from "../../../../test/axe";
import {
  renderRoute,
  resetQueryCache,
  settingsFixture,
  useSnapshots,
} from "../../../../test/fixtures";
import { server } from "../../../../test/server";
import { EventPage } from "../components/public/event-page";
import { partyMessages as party } from "../party-messages";
import { publicEventMessages as text } from "../public-messages";

/*
 * Formulário da confraternização (ADR-031), como o de festas do site da Juventude SALT: seções numeradas, faixa etária,
 * membro ou convidado, acompanhantes, contribuição (itens com quantidade, Pix, os dois ou "não consigo contribuir"), a
 * falta de estoque (BR-104) e a confirmação com "Não esqueça: você vai levar" e o lembrete no WhatsApp.
 */

function partyInfo(overrides: Record<string, unknown> = {}) {
  return {
    accepts_pix: true,
    pix_amount_cents: 4000,
    pix_per_person: false,
    pix_slots: 10,
    pix_slots_left: 9,
    accepts_no_contribution: true,
    age_bands: ["CRIANCA", "JOVEM", "ADULTO"],
    asks_age_band: true,
    max_companions: 2,
    accepts_family: false,
    people_left: null,
    items: [
      { id: 1, name: "Refrigerante 2 L", category: "BEBIDA", remaining: 8 },
      { id: 2, name: "Carne (1 kg)", category: "COMIDA", remaining: 2 },
      { id: 3, name: "Gelo", category: "OUTROS", remaining: 0 },
    ],
    ...overrides,
  };
}

function eventFixture(partyOverrides: Record<string, unknown> = {}) {
  return {
    id: 9,
    slug: "festa",
    title: "Festa de fim de ano",
    excerpt: "Confraternização da igreja.",
    ministry: null,
    starts_at: "2099-12-12T22:00:00Z",
    ends_at: null,
    location: "Salão social",
    banner_small_url: null,
    banner_url: null,
    description: "<p>Venha celebrar.</p>",
    has_minors: false,
    asks_participant_name: true,
    asks_phone: true,
    asks_email: false,
    form_schema: [],
    form_model: "FESTA",
    party: partyInfo(partyOverrides),
    registration: {
      state: "INSCRICOES_ABERTAS",
      deadline: null,
      spots_total: null,
      spots_left: null,
    },
  };
}

const receipt = {
  data: {
    id: 845,
    event_title: "Festa de fim de ano",
    participant_name: "Ana Souza",
    starts_at: "2099-12-12T22:00:00Z",
    confirmation_email_queued: false,
    party: {
      items: [
        { name: "Refrigerante 2 L", quantity: 2 },
        { name: "Carne (1 kg)", quantity: 1 },
      ],
      pix_cents: 4000,
      companions: ["Bia Souza"],
    },
  },
};

function mockEvent(
  event: Record<string, unknown> = eventFixture(),
  respond: () => Response = () => HttpResponse.json(receipt, { status: 201 }),
) {
  const bodies: Array<Record<string, unknown>> = [];
  let current = event;
  server.use(
    http.get("*/sanctum/csrf-cookie", () => new HttpResponse(null, { status: 204 })),
    http.get("*/api/public/events/festa", () => HttpResponse.json({ data: current })),
    http.post("*/api/public/events/festa/register", async ({ request }) => {
      bodies.push((await request.json()) as Record<string, unknown>);
      return respond();
    }),
  );
  return {
    bodies,
    replace: (next: Record<string, unknown>) => {
      current = next;
    },
  };
}

function renderEvent() {
  return renderRoute(() => <EventPage slug="festa" />, "/eventos/festa");
}

const submit = () => screen.getByRole("button", { name: text.confirm });

/** A confirmação vem num pedaço carregado sob demanda: espera o título e devolve o painel dele. */
async function successPanel(): Promise<HTMLElement> {
  const heading = await screen.findByRole("heading", { name: text.successTitle });
  const panel = heading.closest<HTMLElement>('[role="status"]');
  if (panel === null) throw new Error("A confirmação não está num status");
  return panel;
}

async function fillPerson(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Nome completo"), "Ana Souza");
  await user.type(screen.getByLabelText("Telefone"), "31999998888");
  await user.click(screen.getByRole("radio", { name: "Jovem" }));
  await user.click(screen.getByRole("radio", { name: party.member }));
}

beforeEach(() => {
  resetQueryCache();
  useSnapshots({
    settings: settingsFixture({
      features: { events: true },
      pix: {
        pix_key: "20969119000184",
        beneficiary_name: "Primeira Igreja Batista de Lagoa Santa",
        qr_image_url: null,
        copy_paste_code: null,
      },
    }),
  });
});

describe("formulário da confraternização", () => {
  it("mostra as seções numeradas, as faixas aceitas e os itens por categoria com o que resta", async () => {
    mockEvent();
    const { container } = renderEvent();

    expect(await screen.findByRole("group", { name: /Seus dados/ })).toBeVisible();
    expect(screen.getByRole("group", { name: /Acompanhantes/ })).toBeVisible();
    expect(screen.getByRole("group", { name: /Contribuição/ })).toBeVisible();
    const bands = screen.getByRole("group", { name: party.ageBand });
    expect(
      within(bands)
        .getAllByRole("radio")
        .map((radio) => radio.getAttribute("value")),
    ).toEqual(["CRIANCA", "JOVEM", "ADULTO"]);
    // A confraternização não tem e-mail quando o evento não pede, nem perguntas do formulário padrão
    expect(screen.queryByLabelText(/^E-mail/)).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Valor simbólico R\$\s40,00/ })).toBeEnabled();
    expect(screen.getByRole("radio", { name: /Os dois/ })).toBeVisible();

    await userEvent.setup().click(screen.getByRole("radio", { name: /^Levar itens/ }));
    expect(screen.getByText("Bebidas")).toBeVisible();
    expect(screen.getByText("Comidas")).toBeVisible();
    expect(
      screen.getByRole("checkbox", { name: /Refrigerante 2 L\s*8 disp\./ }),
    ).not.toHaveAttribute("aria-disabled");
    expect(screen.getByRole("checkbox", { name: /Gelo\s*esgotado/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );

    await expectNoA11yViolations(container);
  });

  it("BR-103 sem escolher nada, mostra as frases do servidor e leva o foco à primeira", async () => {
    const user = userEvent.setup();
    const { bodies } = mockEvent();
    renderEvent();
    await screen.findByRole("group", { name: party.ageBand });

    await user.type(screen.getByLabelText("Nome completo"), "Ana Souza");
    await user.type(screen.getByLabelText("Telefone"), "31999998888");
    await user.click(screen.getByRole("checkbox", { name: /Li e concordo/ }));
    await user.click(submit());

    expect(await screen.findByText(party.rules.ageBand)).toBeVisible();
    expect(screen.getByText(party.rules.participantType)).toBeVisible();
    expect(screen.getByText(party.rules.contribution)).toBeVisible();
    expect(screen.getByRole("radio", { name: "Criança" })).toHaveFocus();
    expect(screen.getByRole("group", { name: party.ageBand })).toHaveAccessibleDescription(
      party.rules.ageBand,
    );

    // Levar itens sem marcar nenhum
    await user.click(screen.getByRole("radio", { name: "Jovem" }));
    await user.click(screen.getByRole("radio", { name: party.guest }));
    await user.click(screen.getByRole("radio", { name: /^Levar itens/ }));
    await user.click(submit());
    expect(await screen.findByText(party.rules.invitedBy)).toBeVisible();
    expect(screen.getByText(party.rules.items)).toBeVisible();
    expect(bodies).toHaveLength(0);
  });

  it("inscreve com acompanhante, itens com quantidade e Pix, e mostra o que levar, o lembrete e a chave", async () => {
    const user = userEvent.setup();
    const { bodies } = mockEvent();
    renderEvent();
    await screen.findByRole("group", { name: party.ageBand });

    await fillPerson(user);
    await user.click(screen.getByRole("button", { name: party.addCompanion }));
    const companion = screen.getByRole("group", { name: party.companion(1) });
    await user.type(within(companion).getByLabelText(party.companionName), "Bia Souza");
    await user.selectOptions(within(companion).getByLabelText(party.companionAgeBand), "ADULTO");
    await user.click(screen.getByRole("radio", { name: /Os dois/ }));
    await user.click(screen.getByRole("checkbox", { name: /Refrigerante 2 L/ }));
    await user.click(screen.getByRole("button", { name: party.increase("Refrigerante 2 L") }));
    await user.click(screen.getByRole("checkbox", { name: /Carne \(1 kg\)/ }));
    await user.click(screen.getByRole("checkbox", { name: /Li e concordo/ }));
    await user.click(submit());

    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toEqual({
      participant_name: "Ana Souza",
      phone: "+5531999998888",
      answers: {},
      consent: true,
      website: "",
      party: {
        age_band: "JOVEM",
        participant_type: "MEMBRO",
        observation: "NORMAL",
        contribution: "AMBOS",
        items: [
          { item_id: 1, quantity: 2 },
          { item_id: 2, quantity: 1 },
        ],
        companions: [{ name: "Bia Souza", age_band: "ADULTO" }],
      },
    });

    const done = await successPanel();
    expect(within(done).getByRole("heading", { name: text.successTitle })).toHaveFocus();
    expect(done).toHaveTextContent("nº 845");
    expect(done).toHaveTextContent(party.successWithYou("Bia Souza"));
    const toTake = within(done).getByRole("region", { name: party.remember });
    expect(
      within(toTake)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["2× Refrigerante 2 L", "Carne (1 kg)"]);
    const reminder = within(done).getByRole("link", { name: new RegExp(party.saveOnWhatsapp) });
    const href = reminder.getAttribute("href") ?? "";
    expect(href.startsWith("https://wa.me/5531999998888?text=")).toBe(true);
    expect(decodeURIComponent(href)).toContain("*Fiquei de levar:*\n• 2× Refrigerante 2 L");
    expect(done).toHaveTextContent("20.969.119/0001-84");
    expect(within(done).getByRole("button", { name: party.copyKey })).toBeVisible();
  });

  it("BR-110 inscreve a família pela quantidade e avisa para levar o compatível, também na confirmação", async () => {
    const user = userEvent.setup();
    const { bodies } = mockEvent(eventFixture({ accepts_family: true }), () =>
      HttpResponse.json(
        {
          data: {
            ...receipt.data,
            party: { ...receipt.data.party, companions: [], family_size: 5 },
          },
        },
        { status: 201 },
      ),
    );
    const { container } = renderEvent();
    await screen.findByRole("group", { name: party.ageBand });
    await fillPerson(user);
    expect(screen.queryByText(party.familyNoticeTitle)).not.toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: new RegExp(party.family) }));
    expect(screen.queryByRole("button", { name: party.addCompanion })).not.toBeInTheDocument();
    expect(screen.getByText(party.familyNotice(null))).toBeVisible();
    await user.click(screen.getByRole("radio", { name: /^Levar itens/ }));
    await user.click(screen.getByRole("checkbox", { name: /Refrigerante 2 L/ }));
    await user.click(screen.getByRole("checkbox", { name: /Li e concordo/ }));
    await user.click(submit());

    const size = screen.getByRole("textbox", { name: party.familySize });
    expect(await screen.findByText(party.rules.familySize(30))).toBeVisible();
    expect(size).toHaveFocus();
    expect(bodies).toHaveLength(0);

    await user.type(size, "5a");
    expect(size).toHaveValue("5");
    expect(screen.getByText(party.familyNotice(5))).toBeVisible();
    await expectNoA11yViolations(container);
    await user.click(submit());

    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]?.party).toMatchObject({ family_size: 5, companions: [] });
    const done = await successPanel();
    expect(done).toHaveTextContent(party.successFamily(5));
    expect(done).toHaveTextContent(party.familyNotice(5));
  });

  it("sem pedir a faixa etária, o formulário não pergunta a idade", async () => {
    mockEvent(eventFixture({ asks_age_band: false }));
    renderEvent();
    expect(await screen.findByRole("group", { name: party.youAre })).toBeVisible();
    expect(screen.queryByRole("group", { name: party.ageBand })).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: party.addCompanion }));
    expect(screen.queryByLabelText(party.companionAgeBand)).not.toBeInTheDocument();
  });

  it("BR-104 quando falta item, avisa o que faltou, recarrega o estoque e ajusta a escolha", async () => {
    const user = userEvent.setup();
    let attempts = 0;
    const mocked = mockEvent(eventFixture(), () => {
      attempts += 1;
      return attempts === 1
        ? HttpResponse.json(
            {
              error: {
                code: "PARTY_SHORTAGE",
                message: "Não há mais o suficiente de: Carne (1 kg).",
                details: [{ field: "party", code: "item:2", message: "Carne (1 kg)" }],
                traceId: "t-1",
              },
            },
            { status: 409 },
          )
        : HttpResponse.json(receipt, { status: 201 });
    });
    renderEvent();
    await screen.findByRole("group", { name: party.ageBand });

    await fillPerson(user);
    await user.click(screen.getByRole("radio", { name: /^Levar itens/ }));
    await user.click(screen.getByRole("checkbox", { name: /Carne \(1 kg\)/ }));
    await user.click(screen.getByRole("checkbox", { name: /Refrigerante 2 L/ }));
    await user.click(screen.getByRole("checkbox", { name: /Li e concordo/ }));
    mocked.replace(
      eventFixture({
        items: [
          { id: 1, name: "Refrigerante 2 L", category: "BEBIDA", remaining: 8 },
          { id: 2, name: "Carne (1 kg)", category: "COMIDA", remaining: 0 },
        ],
      }),
    );
    await user.click(submit());

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(party.shortage("Carne (1 kg)"));
    expect(alert).toHaveFocus();
    await waitFor(() =>
      expect(screen.getByRole("checkbox", { name: /Carne \(1 kg\)\s*esgotado/ })).toHaveAttribute(
        "aria-disabled",
        "true",
      ),
    );
    expect(screen.getByRole("checkbox", { name: /Carne \(1 kg\)/ })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: /Refrigerante 2 L/ })).toBeChecked();

    await user.click(submit());
    await waitFor(() => expect(mocked.bodies).toHaveLength(2));
    expect((mocked.bodies[1]?.party as { items: unknown[] }).items).toEqual([
      { item_id: 1, quantity: 1 },
    ]);
  });

  it("'Não consigo contribuir agora' não pede itens e a confirmação orienta pelo WhatsApp", async () => {
    const user = userEvent.setup();
    const { bodies } = mockEvent(eventFixture(), () =>
      HttpResponse.json(
        {
          data: {
            ...receipt.data,
            party: { items: [], pix_cents: null, companions: [] },
          },
        },
        { status: 201 },
      ),
    );
    renderEvent();
    await screen.findByRole("group", { name: party.ageBand });

    await fillPerson(user);
    await user.click(screen.getByRole("radio", { name: new RegExp(party.cannotContribute) }));
    expect(screen.queryByRole("group", { name: party.howToContribute })).not.toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: /Li e concordo/ }));
    await user.click(submit());

    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]?.party).toEqual({
      age_band: "JOVEM",
      participant_type: "MEMBRO",
      observation: "NAO_CONSIGO",
      items: [],
      companions: [],
    });
    const done = await successPanel();
    expect(done).toHaveTextContent(party.nextSteps);
    expect(within(done).queryByRole("region", { name: party.remember })).not.toBeInTheDocument();
  });

  it("sem vagas de pessoas, ou sem nada para escolher, mostra o aviso no lugar do formulário", async () => {
    mockEvent(eventFixture({ people_left: 0 }));
    const first = renderEvent();
    expect(await screen.findByRole("heading", { name: party.peopleFullTitle })).toBeVisible();
    expect(screen.queryByRole("button", { name: text.confirm })).not.toBeInTheDocument();
    first.unmount();

    resetQueryCache();
    mockEvent(
      eventFixture({
        accepts_no_contribution: false,
        pix_slots_left: 0,
        items: [{ id: 1, name: "Gelo", category: "OUTROS", remaining: 0 }],
      }),
    );
    renderEvent();
    expect(await screen.findByRole("heading", { name: party.nothingLeftTitle })).toBeVisible();
  });
});
