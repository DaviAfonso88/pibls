import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";

// Confraternização (ADR-031): o formulário de festas no site, a baixa do estoque e o "Reabastecer" no painel. Roda contra
// o build servido com a API de verdade (Apache local em http://localhost:8080 ou homologação), com o Líder de Ministério
// do LocalDevelopmentSeeder, que cria o evento pela API do painel. Com `FEATURE_EVENTS` desligada a suíte é pulada.
//
// Variáveis: E2E_USERS_PASSWORD (a TEST_USERS_PASSWORD do backend). Sem ela, a suíte é pulada. No Docker local, rode com
// E2E_TEST_TIMEOUT=240000 e E2E_EXPECT_TIMEOUT=45000. Envia 3 inscrições e faz 1 login.

const PASSWORD = process.env.E2E_USERS_PASSWORD;

test.skip(
  PASSWORD === undefined,
  "Defina E2E_USERS_PASSWORD (a TEST_USERS_PASSWORD do backend).",
);

const RUN = `E2E${Date.now().toString(36)}`;
const DAY = 24 * 3_600_000;

const phone = () => {
  const tail = String(Math.floor(Math.random() * 90_000_000) + 10_000_000);
  return `(31) 9${tail.slice(0, 4)}-${tail.slice(4)}`;
};
const digits = (value: string) => value.replace(/\D/g, "");

async function csrfToken(request: APIRequestContext) {
  await request.get("/sanctum/csrf-cookie");
  const state = await request.storageState();
  return decodeURIComponent(
    state.cookies.find((cookie) => cookie.name === "XSRF-TOKEN")?.value ?? "",
  );
}

async function signInAsLeader(page: Page) {
  await page.goto("/admin/entrar");
  await page.getByLabel("E-mail").fill("lider@pibls.test");
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD ?? "");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

test.describe("confraternização @adr031", () => {
  test.describe.configure({ mode: "serial" });

  let admin: Page;
  let eventId = 0;
  const slug = `${RUN.toLowerCase()}-festa`;
  const title = `${RUN} Festa`;

  test.beforeAll(async ({ browser, request }) => {
    test.setTimeout(Math.max(test.info().timeout, 300_000));
    const probe = await request.get("/api/public/events");
    test.skip(
      probe.status() === 404,
      "Eventos (R2) estão desligados (FEATURE_EVENTS).",
    );

    admin = await browser.newPage();
    await signInAsLeader(admin);
    const me = (await (await admin.request.get("/api/auth/me")).json()) as {
      data?: { ministry?: { id: number } | null };
    };
    const ministryId = me.data?.ministry?.id ?? 0;
    expect(
      ministryId,
      "o Líder precisa ter ministério vinculado",
    ).toBeGreaterThan(0);

    const token = await csrfToken(admin.request);
    const response = await admin.request.post("/api/admin/events", {
      data: {
        title,
        slug,
        ministry_id: ministryId,
        description: "<p>Confraternização fictícia criada pelo teste E2E.</p>",
        starts_at: new Date(Date.now() + 14 * DAY).toISOString(),
        location: "Salão social",
        is_published: true,
        form_model: "FESTA",
        party_config: {
          accepts_pix: true,
          pix_amount_cents: 4000,
          pix_slots: 5,
          accepts_no_contribution: true,
          age_bands: ["JOVEM", "ADULTO"],
          max_people: 0,
          max_companions: 1,
          accepts_family: true,
        },
        party_items: [
          { name: "Refrigerante 2 L", category: "BEBIDA", quantity: 3 },
          { name: "Carvão", category: "OUTROS", quantity: 1 },
        ],
      },
      headers: { "X-XSRF-TOKEN": token, Origin: "http://localhost:8080" },
    });
    expect(response.status(), await response.text()).toBe(201);
    eventId = ((await response.json()) as { data: { id: number } }).data.id;
  });

  test.afterAll(async () => {
    if (admin === undefined || eventId === 0) return;
    const token = await csrfToken(admin.request);
    // Com inscritos o evento não se exclui (BR-028): sai do ar
    await admin.request.patch(`/api/admin/events/${eventId}`, {
      data: { is_published: false },
      headers: { "X-XSRF-TOKEN": token, Origin: "http://localhost:8080" },
    });
    await admin.close();
  });

  test("inscreve levando itens e Pix e mostra o que levar, sem violação de acessibilidade", async ({
    page,
  }) => {
    await page.goto(`/eventos/${slug}`);
    await expect(
      page.getByRole("heading", { level: 1, name: title }),
    ).toBeVisible();

    await page.getByLabel("Nome completo").fill("Ana Teste Festa");
    await page.getByLabel("Telefone", { exact: true }).fill(phone());
    await page.getByRole("radio", { name: "Jovem" }).check();
    await page.getByRole("radio", { name: "Sou membro da PIB" }).check();
    await page.getByRole("radio", { name: /^Os dois/ }).check();
    await page.getByRole("checkbox", { name: /Refrigerante 2 L/ }).click();
    await page
      .getByRole("button", { name: "Aumentar Refrigerante 2 L" })
      .click();
    await page.getByRole("checkbox", { name: /Li e concordo/ }).click();

    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(axe.violations.map((violation) => violation.id)).toEqual([]);

    await page.getByRole("button", { name: "Confirmar inscrição" }).click();

    const done = page
      .getByRole("status")
      .filter({ hasText: "Inscrição confirmada!" });
    await expect(
      done.getByRole("heading", { name: "Não esqueça: você vai levar" }),
    ).toBeVisible();
    await expect(done.getByRole("listitem")).toHaveText([
      "2× Refrigerante 2 L",
    ]);
    await expect(
      done.getByRole("link", { name: /Salvar no meu WhatsApp/ }),
    ).toHaveAttribute("href", /^https:\/\/wa\.me\/55\d+\?text=/);
  });

  test("BR-104 o item escolhido sai do estoque público", async ({
    request,
  }) => {
    const response = await request.get(`/api/public/events/${slug}`);
    const body = (await response.json()) as {
      data: {
        party: {
          items: Array<{ id: number; name: string; remaining: number }>;
          pix_slots_left: number;
        };
      };
    };
    const soda = body.data.party.items.find(
      (item) => item.name === "Refrigerante 2 L",
    );
    expect(soda?.remaining).toBe(1);
    expect(body.data.party.pix_slots_left).toBe(4);

    // Pedir mais do que resta é recusado com o nome do que faltou
    const token = await csrfToken(request);
    const refused = await request.post(`/api/public/events/${slug}/register`, {
      data: {
        participant_name: "Bruno Teste Festa",
        phone: `+55${digits(phone())}`,
        answers: {},
        consent: true,
        website: "",
        party: {
          age_band: "ADULTO",
          participant_type: "MEMBRO",
          observation: "NORMAL",
          contribution: "ITENS",
          items: [{ item_id: soda?.id ?? 0, quantity: 2 }],
          companions: [],
        },
      },
      headers: { "X-XSRF-TOKEN": token, Origin: "http://localhost:8080" },
    });
    expect(refused.status()).toBe(409);
    expect(
      ((await refused.json()) as { error: { code: string; message: string } })
        .error,
    ).toEqual(
      expect.objectContaining({
        code: "PARTY_SHORTAGE",
        message: "Não há mais o suficiente de: Refrigerante 2 L.",
      }),
    );
  });

  test("BR-110 inscreve a família, avisa a quantidade e mostra o total nos inscritos", async ({
    page,
  }) => {
    await page.goto(`/eventos/${slug}`);
    await page.getByLabel("Nome completo").fill("Carla Teste Familia");
    await page.getByLabel("Telefone", { exact: true }).fill(phone());
    await page.getByRole("radio", { name: "Adulto" }).check();
    await page.getByRole("radio", { name: "Sou membro da PIB" }).check();
    await page.getByRole("radio", { name: /^Para a família/ }).check();
    await page.getByLabel("Quantas pessoas da família vão?").fill("5");
    await page.getByRole("radio", { name: /^Levar itens/ }).check();
    await page.getByRole("checkbox", { name: /Carvão/ }).click();
    await expect(
      page.getByText(
        "Vocês são 5 pessoas. Leve uma quantidade compatível com esse número.",
      ),
    ).toBeVisible();
    await page.getByRole("checkbox", { name: /Li e concordo/ }).click();

    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(axe.violations.map((violation) => violation.id)).toEqual([]);

    await page.getByRole("button", { name: "Confirmar inscrição" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Inscrição confirmada!" }),
    ).toContainText("Inscrição da família: 5 pessoas.");

    // A tabela do painel é do desktop; em 360 px a lista vira cartões
    await admin.setViewportSize({ width: 1280, height: 800 });
    await admin.goto(`/admin/eventos/${eventId}/inscritos`);
    await expect(
      admin.getByRole("columnheader", { name: "Quem fez a inscrição" }),
    ).toBeVisible();
    await expect(
      admin.getByRole("columnheader", { name: "Pessoas da família" }),
    ).toBeVisible();
    const row = admin
      .getByRole("row")
      .filter({ hasText: "Carla Teste Familia" });
    await expect(
      row.getByRole("cell", { name: "5", exact: true }),
    ).toBeVisible();
  });

  test("BR-106 o painel mostra o estoque e reabastece", async () => {
    await admin.goto(`/admin/eventos/${eventId}/estoque`);
    await expect(
      admin.getByRole("heading", { level: 1, name: "Estoque" }),
    ).toBeVisible();
    await expect(admin.getByText("Ana Teste Festa (2×)")).toBeVisible();

    await admin
      .getByRole("button", { name: "Reabastecer Refrigerante 2 L" })
      .click();
    const dialog = admin.getByRole("dialog", {
      name: "Estoque de Refrigerante 2 L",
    });
    await dialog
      .getByRole("textbox", { name: "Unidades a acrescentar" })
      .fill("4");
    await expect(dialog).toContainText("Novo total: 7 · ficam 5 disponíveis");
    await dialog.getByRole("button", { name: "Acrescentar" }).click();
    await expect(admin.getByText("Estoque atualizado.")).toBeVisible();
    await expect(admin.getByText("Restam 5")).toBeVisible();
  });
});
