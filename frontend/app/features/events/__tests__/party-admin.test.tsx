import "../../../../test/prosemirror";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { expectNoA11yViolations } from "../../../../test/axe";
import { mockAdminDefaults, mockMe, renderAdmin, userFixture } from "../../../../test/admin";
import { resetQueryCache, settingsFixture, useSnapshots } from "../../../../test/fixtures";
import { server } from "../../../../test/server";
import { partyAdminMessages } from "../party-admin-messages";

/*
 * Confraternização no painel (ADR-031): o modelo do formulário, as regras e os itens no cadastro (BR-107 a BR-109), e a
 * página de estoque com "Reabastecer" (BR-106) e o lembrete pelo WhatsApp.
 */

const COMUNICACAO = userFixture("COMUNICACAO");
const SECRETARIA = userFixture("SECRETARIA");
const { model, editor, rules, stock, restock } = partyAdminMessages;

beforeEach(() => {
  resetQueryCache();
  useSnapshots({ settings: settingsFixture({ features: { events: true } }) });
  mockAdminDefaults();
  mockMe(COMUNICACAO);
  window.localStorage.clear();
  server.use(http.get("*/sanctum/csrf-cookie", () => new HttpResponse(null, { status: 204 })));
});

const partyConfig = {
  accepts_pix: true,
  pix_amount_cents: 4000,
  pix_slots: 10,
  pix_per_person: false,
  accepts_no_contribution: true,
  age_bands: ["CRIANCA", "ADOLESCENTE", "JOVEM", "ADULTO"],
  max_people: 0,
  max_companions: 2,
  asks_age_band: true,
  accepts_family: false,
};

function partyEvent(overrides: Record<string, unknown> = {}) {
  return {
    id: 9,
    slug: "festa",
    title: "Festa de fim de ano",
    excerpt: "Confraternização.",
    ministry: { id: 2, name: "Música" },
    starts_at: "2099-12-12T22:00:00Z",
    ends_at: null,
    location: "Salão social",
    banner_small_url: null,
    registration: {
      state: "INSCRICOES_ABERTAS",
      deadline: null,
      spots_total: null,
      spots_left: null,
    },
    description: "<p>Venha celebrar.</p>",
    banner_url: null,
    has_minors: false,
    asks_participant_name: true,
    asks_phone: true,
    asks_email: false,
    form_schema: [],
    form_model: "FESTA",
    party_config: partyConfig,
    party_items: [
      { id: 1, name: "Refrigerante 2 L", category: "BEBIDA", quantity: 10, used: 3 },
      { id: 2, name: "Carvão", category: "OUTROS", quantity: 5, used: 0 },
    ],
    is_published: true,
    max_spots: null,
    registration_deadline: null,
    registrations_count: 2,
    updated_at: "2026-12-10T13:10:00Z",
    updated_by: { id: 7, name: "Rafael Souza" },
    ...overrides,
  };
}

async function fillBasics(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByRole("textbox", { name: "Nome" }), "Festa de fim de ano");
  await user.selectOptions(screen.getByRole("combobox", { name: /^Ministério responsável/ }), "2");
  fireEvent.change(screen.getByLabelText("Começa"), { target: { value: "2099-12-12T19:00" } });
  await user.type(screen.getByRole("textbox", { name: "Local" }), "Salão social");
  await screen.findByRole("textbox", { name: "Descrição" });
  fireEvent.paste(screen.getByRole("textbox", { name: "Descrição" }), {
    clipboardData: {
      types: ["text/html", "text/plain"],
      getData: (type: string) =>
        type === "text/html" ? "<p>Venha celebrar.</p>" : "Venha celebrar.",
      files: [],
      items: [],
    },
  });
  await waitFor(() =>
    expect(screen.getByRole("textbox", { name: "Descrição" })).toHaveTextContent("Venha celebrar."),
  );
}

describe("cadastro da confraternização", () => {
  it("troca o construtor pelas regras e itens e envia o modelo, as regras e os itens", async () => {
    let sent: Record<string, unknown> | null = null;
    server.use(
      http.post("*/api/admin/events", async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ data: partyEvent({ is_published: false }) }, { status: 201 });
      }),
      http.get("*/api/admin/events/9", () => HttpResponse.json({ data: partyEvent() })),
    );
    const user = userEvent.setup();
    const { container } = renderAdmin("/admin/eventos/novo");
    await fillBasics(user);

    await user.click(screen.getByRole("radio", { name: new RegExp(model.party) }));
    expect(screen.queryByRole("button", { name: /Adicionar pergunta/ })).not.toBeInTheDocument();
    expect(screen.getByText(model.partyNote)).toBeVisible();
    const pix = screen.getByRole("textbox", { name: editor.pixAmount });
    await user.clear(pix);
    await user.type(pix, "30,50");
    await user.type(screen.getByRole("textbox", { name: editor.maxCompanions }), "{backspace}3");
    await user.click(screen.getByRole("checkbox", { name: "Criança" }));
    await user.click(screen.getByRole("button", { name: editor.addItem }));
    await user.type(screen.getByRole("textbox", { name: editor.item }), "Carne (1 kg)");
    await user.clear(screen.getByRole("textbox", { name: editor.quantity }));
    await user.type(screen.getByRole("textbox", { name: editor.quantity }), "6");
    await expectNoA11yViolations(container);

    await user.click(screen.getByRole("button", { name: "Salvar rascunho" }));

    await waitFor(() => expect(sent).not.toBeNull());
    expect(sent).toMatchObject({
      form_model: "FESTA",
      form_schema: [],
      asks_participant_name: true,
      asks_phone: true,
      party_config: {
        accepts_pix: true,
        pix_amount_cents: 3050,
        pix_slots: 10,
        accepts_no_contribution: true,
        age_bands: ["ADOLESCENTE", "JOVEM", "ADULTO"],
        max_people: 0,
        max_companions: 3,
      },
      party_items: [{ name: "Carne (1 kg)", category: "COMIDA", quantity: 6 }],
    });
  }, 30_000);

  it("a opção das faixas etárias abre e fecha a lista, e a de família vai no envio", async () => {
    let sent: Record<string, unknown> | null = null;
    server.use(
      http.post("*/api/admin/events", async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ data: partyEvent({ is_published: false }) }, { status: 201 });
      }),
      http.get("*/api/admin/events/9", () => HttpResponse.json({ data: partyEvent() })),
    );
    const user = userEvent.setup();
    renderAdmin("/admin/eventos/novo");
    await fillBasics(user);
    await user.click(screen.getByRole("radio", { name: new RegExp(model.party) }));

    const asksAge = screen.getByRole("checkbox", { name: new RegExp(`^${editor.asksAgeBand}`) });
    expect(asksAge).toBeChecked();
    // Sem nenhuma faixa marcada não salva; com a opção desligada, a lista some e o erro não vale mais
    for (const band of ["Criança", "Adolescente", "Jovem", "Adulto"]) {
      await user.click(screen.getByRole("checkbox", { name: band }));
    }
    await user.click(screen.getByRole("button", { name: "Salvar rascunho" }));
    expect(await screen.findByText(rules.ageBands)).toBeVisible();
    await user.click(asksAge);
    expect(screen.queryByRole("group", { name: editor.ageBands })).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("checkbox", { name: new RegExp(`^${editor.acceptsFamily}`) }),
    );
    await user.click(screen.getByRole("button", { name: "Salvar rascunho" }));

    await waitFor(() => expect(sent).not.toBeNull());
    expect(sent).toMatchObject({ party_config: { asks_age_band: false, accepts_family: true } });
  }, 30_000);

  it("BR-108 sem item e sem Pix, não envia e diz o que falta", async () => {
    let calls = 0;
    server.use(
      http.post("*/api/admin/events", () => {
        calls += 1;
        return HttpResponse.json({ data: partyEvent() }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderAdmin("/admin/eventos/novo");
    await fillBasics(user);

    await user.click(screen.getByRole("radio", { name: new RegExp(model.party) }));
    await user.click(screen.getByRole("checkbox", { name: new RegExp(`^${editor.acceptsPix}`) }));
    expect(screen.queryByRole("textbox", { name: editor.pixAmount })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Salvar rascunho" }));

    expect(await screen.findByText(rules.itemOrPix)).toBeVisible();
    expect(calls).toBe(0);
    expect(screen.getByText(rules.itemOrPix)).toHaveFocus();
  });

  it("salva mesmo com uma pergunta em branco deixada no modelo padrão, que sai da tela na festa", async () => {
    let sent: Record<string, unknown> | null = null;
    server.use(
      http.post("*/api/admin/events", async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ data: partyEvent({ is_published: false }) }, { status: 201 });
      }),
      http.get("*/api/admin/events/9", () => HttpResponse.json({ data: partyEvent() })),
    );
    const user = userEvent.setup();
    renderAdmin("/admin/eventos/novo");
    await fillBasics(user);

    await user.click(screen.getByRole("button", { name: /Adicionar pergunta/ }));
    await user.click(screen.getByRole("radio", { name: new RegExp(model.party) }));
    await user.click(screen.getByRole("button", { name: editor.addItem }));
    await user.type(screen.getByRole("textbox", { name: editor.item }), "Carvão");
    await user.click(screen.getByRole("button", { name: "Salvar rascunho" }));

    await waitFor(() => expect(sent).not.toBeNull());
    expect(sent).toMatchObject({ form_model: "FESTA", form_schema: [] });
  }, 30_000);

  it("as quantidades só aceitam algarismos, e o erro de um item leva o foco até ele", async () => {
    const user = userEvent.setup();
    renderAdmin("/admin/eventos/novo");
    await fillBasics(user);

    await user.click(screen.getByRole("radio", { name: new RegExp(model.party) }));
    await user.click(screen.getByRole("button", { name: editor.addItem }));
    const quantity = screen.getByRole("textbox", { name: editor.quantity });
    await user.clear(quantity);
    await user.type(quantity, "1a0,5-x");
    expect(quantity).toHaveValue("105");
    await user.clear(quantity);
    await user.paste("12 kg");
    expect(quantity).toHaveValue("12");

    const companions = screen.getByRole("textbox", { name: editor.maxCompanions });
    await user.clear(companions);
    await user.type(companions, "2b");
    expect(companions).toHaveValue("2");

    await user.click(screen.getByRole("button", { name: "Salvar rascunho" }));
    const name = screen.getByRole("textbox", { name: editor.item });
    await waitFor(() => expect(name).toHaveFocus());
    expect(name).toHaveAttribute("aria-invalid", "true");
  }, 30_000);
});

describe("edição da confraternização", () => {
  it("BR-107 item já escolhido mostra quantos foram e não tem remover; o 409 do servidor aparece", async () => {
    server.use(
      http.get("*/api/admin/events/9", () => HttpResponse.json({ data: partyEvent() })),
      http.patch("*/api/admin/events/9", () =>
        HttpResponse.json(
          {
            error: {
              code: "PARTY_ITEM_IN_USE",
              message:
                "Já há inscrições com Carvão. Esses itens não podem sair da lista; para não receber mais, retire as unidades livres no estoque.",
              details: [],
              traceId: "t",
            },
          },
          { status: 409 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderAdmin("/admin/eventos/9");

    expect(await screen.findByRole("link", { name: stock.link })).toHaveAttribute(
      "href",
      "/admin/eventos/9/estoque",
    );
    expect(screen.getByText(editor.chosen(3))).toBeVisible();
    expect(
      screen.queryByRole("button", { name: editor.removeItem("Refrigerante 2 L") }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: editor.removeItem("Carvão") }));
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));

    expect((await screen.findAllByText(/Já há inscrições com Carvão/)).length).toBeGreaterThan(0);
  });

  it("BR-109 com inscrições, o modelo do formulário fica travado", async () => {
    server.use(http.get("*/api/admin/events/9", () => HttpResponse.json({ data: partyEvent() })));
    renderAdmin("/admin/eventos/9");

    const standard = await screen.findByRole("radio", { name: new RegExp(model.standard) });
    expect(standard).toBeDisabled();
    expect(screen.getByRole("radio", { name: new RegExp(model.party) })).toBeChecked();
    expect(screen.getByRole("group", { name: model.legend })).toHaveAccessibleDescription(
      model.locked,
    );
  });
});

const stockData = {
  can_manage: true,
  items: [
    {
      id: 1,
      name: "Refrigerante 2 L",
      category: "BEBIDA",
      quantity: 10,
      used: 3,
      remaining: 7,
      excess: 0,
      choices: [{ registration_id: 5, name: "Ana Souza", phone: "+5531999998888", quantity: 3 }],
    },
    {
      id: 2,
      name: "Carne",
      category: "COMIDA",
      quantity: 2,
      used: 2,
      remaining: 0,
      excess: 0,
      choices: [{ registration_id: 6, name: "Bruno Lima", phone: "+5531988887777", quantity: 2 }],
    },
  ],
  pix: {
    enabled: true,
    amount_cents: 4000,
    per_person: false,
    slots: 5,
    used: 1,
    remaining: 4,
    excess: 0,
    choices: [
      {
        registration_id: 5,
        name: "Ana Souza",
        phone: "+5531999998888",
        quantity: 1,
        pix_cents: 4000,
      },
    ],
  },
  people: { count: 3, limit: null, registrations: 2 },
  registrations: [
    {
      registration_id: 5,
      name: "Ana Souza",
      phone: "+5531999998888",
      people: 1,
      items: [{ id: 1, name: "Refrigerante 2 L", quantity: 3 }],
      pix_cents: 4000,
    },
    {
      registration_id: 6,
      name: "Bruno Lima",
      phone: "+5531988887777",
      people: 2,
      items: [{ id: 2, name: "Carne", quantity: 2 }],
      pix_cents: null,
    },
  ],
};

function mockStock(data: Record<string, unknown> = stockData) {
  const adjustments: Array<Record<string, unknown>> = [];
  server.use(
    http.get("*/api/admin/events/9", () => HttpResponse.json({ data: partyEvent() })),
    http.get("*/api/admin/events/9/party-stock", () => HttpResponse.json({ data })),
    http.post("*/api/admin/events/9/party-items/:item/stock", async ({ request }) => {
      adjustments.push((await request.json()) as Record<string, unknown>);
      return HttpResponse.json({
        data: { id: 1, name: "Refrigerante 2 L", quantity: 15, used: 3, remaining: 12 },
      });
    }),
  );
  return adjustments;
}

describe("estoque", () => {
  it("mostra os números, cada item com o que resta e quem escolheu, e o Pix", async () => {
    mockStock();
    const { container } = renderAdmin("/admin/eventos/9/estoque");

    expect(await screen.findByRole("heading", { level: 1, name: stock.title })).toBeVisible();
    expect(await screen.findByText(stock.itemsLeft)).toBeVisible();
    expect(screen.getByText(stock.itemsLeftHint(12))).toBeVisible();
    expect(screen.getByText(stock.left(7))).toBeVisible();
    expect(screen.getByText(stock.soldOut)).toBeVisible();
    const pix = screen.getByRole("region", { name: stock.pixSection });
    expect(within(pix).getByText(stock.left(4))).toBeVisible();
    expect(screen.getByRole("link", { name: stock.byItem })).toHaveAttribute(
      "aria-current",
      "page",
    );
    const reminder = screen.getAllByRole("link", { name: stock.reminderLabel("Ana Souza") })[0];
    expect(decodeURIComponent(reminder?.getAttribute("href") ?? "")).toContain(
      "*Você ficou de levar:*\n• 3× Refrigerante 2 L",
    );
    await expectNoA11yViolations(container);
  });

  it("BR-106 'Reabastecer' acrescenta ou retira só as unidades livres", async () => {
    const adjustments = mockStock();
    const user = userEvent.setup();
    renderAdmin("/admin/eventos/9/estoque");

    await user.click(
      await screen.findByRole("button", { name: restock.buttonLabel("Refrigerante 2 L") }),
    );
    const dialog = await screen.findByRole("dialog", { name: restock.title("Refrigerante 2 L") });
    await user.click(within(dialog).getByRole("radio", { name: restock.remove }));
    expect(within(dialog).getByText(restock.canRemove(7))).toBeVisible();
    await user.type(within(dialog).getByRole("textbox", { name: restock.unitsRemove }), "8");
    expect(within(dialog).getAllByText(restock.tooMany(7)).length).toBeGreaterThan(0);
    expect(within(dialog).getByRole("button", { name: restock.remove })).toBeDisabled();

    await user.click(within(dialog).getByRole("radio", { name: restock.add }));
    const units = within(dialog).getByRole("textbox", { name: restock.unitsAdd });
    await user.clear(units);
    await user.type(units, "-5x");
    expect(units).toHaveValue("5");
    expect(dialog).toHaveTextContent(`${restock.newTotal} 15 · ${restock.freeAfter(12)}`);
    await user.click(within(dialog).getByRole("button", { name: restock.add }));

    await waitFor(() => expect(adjustments).toEqual([{ operation: "ADD", units: 5 }]));
    expect(await screen.findByText(restock.saved)).toBeVisible();
  });

  it("'Por pessoa' lista o que cada inscrição leva, com o lembrete", async () => {
    mockStock();
    renderAdmin("/admin/eventos/9/estoque?ver=pessoas");

    const table = await screen.findByRole("table", {
      name: stock.tableCaption("Festa de fim de ano"),
    });
    expect(within(table).getByText(/^3× Refrigerante 2 L \+ Pix R\$\s40,00$/)).toBeVisible();
    expect(within(table).getByText("2× Carne")).toBeVisible();
  });

  it("quem só lê inscritos vê o estoque, sem 'Reabastecer'", async () => {
    mockMe(SECRETARIA);
    mockStock({ ...stockData, can_manage: false });
    renderAdmin("/admin/eventos/9/estoque");

    expect(await screen.findByText(stock.left(7))).toBeVisible();
    expect(screen.queryByRole("button", { name: /Reabastecer/ })).not.toBeInTheDocument();
  });
});
