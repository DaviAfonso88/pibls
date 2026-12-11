import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Almoxarifado (spec 002). Roda contra o build servido com a API de verdade (Apache local em http://localhost:8080 ou
// homologação), com os usuários do LocalDevelopmentSeeder. Os itens são fictícios e têm um marcador único por rodada; como
// item com movimentação não é excluído, os criados aqui ficam no banco local.
//
// Variáveis: E2E_USERS_PASSWORD (a TEST_USERS_PASSWORD do backend). Sem ela, a suíte é pulada.
//
// No Docker local, rode com E2E_TEST_TIMEOUT=360000 e E2E_EXPECT_TIMEOUT=90000 (cada requisição leva ~10 s).
// Entre rodadas seguidas: `docker compose exec app php artisan cache:clear` (limite de logins).

const PASSWORD = process.env.E2E_USERS_PASSWORD;

test.skip(PASSWORD === undefined, "Defina E2E_USERS_PASSWORD (a TEST_USERS_PASSWORD do backend).");

const RUN = `E2E${Date.now().toString(36)}`;
const BOWL = `Vasilha de plástico ${RUN}`;
const EMPTY_BOX = `Caixa vazia ${RUN}`;

async function signIn(page: Page, email: string) {
  await page.goto("/admin/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD ?? "");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

async function checkAccessibility(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    results.violations
      .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
      .map(
        (violation) =>
          `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`,
      ),
  ).toEqual([]);
}

async function fillNewItem(page: Page, name: string, quantity: number) {
  await page.goto("/admin/almoxarifado/novo");
  await page.getByLabel("Nome", { exact: true }).fill(name);
  await page.getByLabel("Categoria").selectOption({ label: "Copa e cozinha" });
  await page.getByRole("radio", { name: "Material de consumo" }).check();
  await page.getByLabel("Unidade", { exact: true }).selectOption({ label: "Unidade" });
  await page.getByLabel("Quantidade inicial").fill(String(quantity));
  await page.getByLabel(/^Local/).fill("Despensa da cozinha");
  await page.getByRole("button", { name: "Salvar" }).click();
}

const itemsTable = (page: Page) => page.getByRole("table", { name: "Itens do almoxarifado" });

test.describe.configure({ mode: "serial" });

test.describe("Almoxarifado: cadastro e organização dos itens @inventory-us1", () => {
  test("quem gerencia o estoque cadastra, encontra sem acento, edita, desativa e exclui", async ({
    page,
  }) => {
    await signIn(page, "almoxarifado@pibls.test");
    await page
      .getByRole("navigation", { name: "Painel" })
      .getByRole("link", { name: "Almoxarifado" })
      .click();
    await expect(page.getByRole("heading", { level: 1, name: "Almoxarifado" })).toBeVisible();
    await expect(itemsTable(page)).toBeVisible();
    await checkAccessibility(page);

    await page.getByRole("link", { name: "Novo item" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Novo item" })).toBeVisible();
    await checkAccessibility(page);

    await fillNewItem(page, BOWL, 30);
    await expect(page.getByRole("heading", { level: 1, name: BOWL })).toBeVisible();
    await expect(page.getByText("30 unidades", { exact: true })).toBeVisible();
    await expect(page.getByText(/^Cadastrado por Teste Almoxarifado em /)).toBeVisible();
    await checkAccessibility(page);

    // O mesmo nome, sem acento e em maiúsculas, é recusado (BR-090)
    await fillNewItem(page, `VASILHA DE PLASTICO ${RUN}`, 1);
    await expect(page.getByText("Já existe um item com este nome.")).toBeVisible();

    // A busca ignora acentos e fica no endereço
    await page.goto("/admin/almoxarifado");
    await page.getByRole("searchbox", { name: "Buscar pelo nome" }).fill(`plastico ${RUN}`);
    await expect(page).toHaveURL(/[?&]busca=plastico/);
    await itemsTable(page).getByRole("link", { name: BOWL }).click();

    await page.getByRole("link", { name: "Editar" }).click();
    await expect(page.getByRole("heading", { level: 1, name: `Editar ${BOWL}` })).toBeVisible();
    await expect(page.getByLabel("Quantidade inicial")).toHaveCount(0);
    await page.getByLabel(/^Local/).fill("Salão social");
    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText("Item atualizado.")).toBeVisible();
    await expect(page.getByText("Salão social", { exact: true })).toBeVisible();

    // Com saldo, não desativa (BR-096)
    await page.getByRole("button", { name: "Desativar" }).click();
    const refusal = page.getByRole("alertdialog");
    await refusal.getByRole("button", { name: "Desativar" }).click();
    await expect(
      refusal.getByText("Zere o saldo com uma saída ou um ajuste antes de desativar o item."),
    ).toBeVisible();
    await refusal.getByRole("button", { name: "Cancelar" }).click();

    // Com saldo zero, desativa: sai da lista padrão e aparece em "Inativos"
    await fillNewItem(page, EMPTY_BOX, 0);
    await expect(page.getByRole("heading", { level: 1, name: EMPTY_BOX })).toBeVisible();
    await page.getByRole("button", { name: "Desativar" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Desativar" }).click();
    await expect(page.getByText("Item desativado.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Reativar" })).toBeVisible();

    await page.goto(`/admin/almoxarifado?busca=${RUN}`);
    await expect(itemsTable(page).getByRole("link", { name: BOWL })).toBeVisible();
    await expect(itemsTable(page).getByRole("link", { name: EMPTY_BOX })).toHaveCount(0);
    await page.getByRole("combobox", { name: "Situação" }).selectOption({ label: "Inativos" });
    await expect(page).toHaveURL(/[?&]situacao=inativos/);
    await expect(itemsTable(page).getByRole("link", { name: EMPTY_BOX })).toBeVisible();
    await checkAccessibility(page);

    // Sem entrada, saída ou ajuste, o cadastro pode ser excluído (BR-102)
    await itemsTable(page).getByRole("link", { name: EMPTY_BOX }).click();
    await page.getByRole("button", { name: "Excluir" }).click();
    await checkAccessibility(page);
    await page.getByRole("alertdialog").getByRole("button", { name: "Excluir" }).click();
    await expect(page.getByText("Item excluído.")).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/almoxarifado$/);
    await page.goto(`/admin/almoxarifado?situacao=todos&busca=${RUN}`);
    await expect(itemsTable(page).getByRole("link", { name: BOWL })).toBeVisible();
    await expect(itemsTable(page).getByRole("link", { name: EMPTY_BOX })).toHaveCount(0);
  });

  test("quem não tem permissão do estoque não vê o menu nem entra pelo endereço", async ({
    page,
  }) => {
    await signIn(page, "pastoral@pibls.test");
    await expect(
      page.getByRole("navigation", { name: "Painel" }).getByRole("link", { name: "Almoxarifado" }),
    ).toHaveCount(0);

    for (const path of ["/admin/almoxarifado", "/admin/almoxarifado/novo"]) {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { name: "Você não tem acesso a esta área" }),
      ).toBeVisible();
    }
    expect((await page.request.get("/api/admin/inventory/items")).status()).toBe(403);
  });
});

test.describe("Almoxarifado: entradas, saídas e ajustes @inventory-us2", () => {
  const CUPS = `Copo descartável ${RUN}`;

  test("quem gerencia o estoque registra entrada, saída e ajuste de contagem", async ({ page }) => {
    await signIn(page, "almoxarifado@pibls.test");
    await fillNewItem(page, CUPS, 28);
    await expect(page.getByRole("heading", { level: 1, name: CUPS })).toBeVisible();

    const dialog = page.getByRole("dialog");
    const submit = dialog.getByRole("button", { name: "Registrar" });
    const balance = (text: string) => page.getByRole("main").getByText(text, { exact: true });

    // Entrada
    await page.getByRole("button", { name: "Entrada", exact: true }).click();
    const quantity = dialog.getByLabel("Quantidade", { exact: true });
    await expect(quantity).toBeFocused();
    await checkAccessibility(page);
    await quantity.fill("2");
    await submit.click();
    await expect(page.getByText("Entrada registrada. Saldo: 30 unidades.")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Entrada", exact: true })).toBeFocused();

    // Saída, com o saldo depois à vista
    await page.getByRole("button", { name: "Saída", exact: true }).click();
    await quantity.fill("5");
    await expect(dialog.getByRole("status")).toHaveText("Saldo depois: 25 unidades");
    await dialog.getByLabel(/^Observação/).fill("Culto de domingo");
    await submit.click();
    await expect(page.getByText("Saída registrada. Saldo: 25 unidades.")).toBeVisible();
    await expect(balance("25 unidades")).toBeVisible();

    // Acima do saldo, não registra (BR-093)
    await page.getByRole("button", { name: "Saída", exact: true }).click();
    await quantity.fill("100");
    await submit.click();
    await expect(dialog.getByText("Saldo insuficiente: há 25 em estoque.")).toBeVisible();
    await checkAccessibility(page);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    // Ajuste: sem motivo é recusado (BR-094); com motivo, o saldo passa a ser o contado
    await page.getByRole("button", { name: "Ajuste de contagem" }).click();
    await dialog.getByLabel("Quantidade contada").fill("22");
    await expect(dialog.getByRole("status")).toHaveText("−3 em relação ao saldo");
    await submit.click();
    await expect(dialog.getByText("Explique o motivo do ajuste.")).toBeVisible();
    await dialog.getByLabel("Observação", { exact: true }).fill("Inventário");
    await submit.click();
    await expect(page.getByText("Ajuste registrado. Saldo: 22 unidades.")).toBeVisible();

    await page.reload();
    await expect(balance("22 unidades")).toBeVisible();
  });
});

test.describe("Almoxarifado: quem cadastrou, alterou e movimentou @inventory-us3", () => {
  const TOWELS = `Toalha de mesa ${RUN}`;

  test("o histórico guarda o autor de cada ocorrência e a edição simultânea é avisada", async ({
    page,
    browser,
  }) => {
    await signIn(page, "almoxarifado@pibls.test");
    await fillNewItem(page, TOWELS, 8);
    await expect(page.getByRole("heading", { level: 1, name: TOWELS })).toBeVisible();
    const itemPath = new URL(page.url()).pathname;

    // A primeira pessoa deixa a edição aberta
    await page.getByRole("link", { name: "Editar" }).click();
    await expect(page.getByRole("heading", { level: 1, name: `Editar ${TOWELS}` })).toBeVisible();

    // A segunda, no navegador dela, muda o local e registra uma saída
    const context = await browser.newContext();
    const other = await context.newPage();
    await signIn(other, "almoxarifado2@pibls.test");
    await other.goto(`${itemPath}/editar`);
    await other.getByLabel(/^Local/).fill("Salão social");
    await other.getByRole("button", { name: "Salvar" }).click();
    await expect(other.getByText("Item atualizado.")).toBeVisible();
    await other.getByRole("button", { name: "Saída", exact: true }).click();
    await other.getByRole("dialog").getByLabel("Quantidade", { exact: true }).fill("3");
    await other.getByRole("dialog").getByRole("button", { name: "Registrar" }).click();
    await expect(other.getByText("Saída registrada. Saldo: 5 unidades.")).toBeVisible();
    await context.close();

    // A primeira salva por cima: é avisada e nada é sobrescrito (BR-097)
    await page.getByLabel(/^Local/).fill("Cantina");
    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(
      page.getByText("Este item foi alterado por outra pessoa enquanto você editava."),
    ).toBeVisible();
    await expect(page.getByLabel(/^Local/)).toHaveValue("Cantina");

    await page.goto(itemPath);
    await expect(page.getByText(/^Cadastrado por Teste Almoxarifado em /)).toBeVisible();
    await expect(page.getByText(/^Última alteração por Teste Almoxarifado Dois em /)).toBeVisible();

    const history = page.getByRole("region", { name: "Histórico" });
    const entries = history.getByRole("table", { name: "Histórico" }).locator("tbody tr");
    await expect(entries).toHaveCount(4);
    await expect(entries.nth(0)).toContainText("Saída");
    await expect(entries.nth(0)).toContainText("−3 unidades");
    await expect(entries.nth(0)).toContainText("de 8 para 5");
    await expect(entries.nth(0).getByRole("cell").last()).toHaveText("Teste Almoxarifado Dois");
    await expect(entries.nth(1)).toContainText(
      "Alterou Local: “Despensa da cozinha” → “Salão social”",
    );
    await expect(entries.nth(1).getByRole("cell").last()).toHaveText("Teste Almoxarifado Dois");
    await expect(entries.nth(2)).toContainText("Saldo inicial");
    await expect(entries.nth(3)).toContainText("Cadastrou o item");
    await expect(entries.nth(3)).not.toContainText("Dois");

    // Nenhuma ocorrência se altera ou se apaga (BR-098)
    await expect(history.getByRole("button")).toHaveCount(0);
    await expect(history.getByRole("link")).toHaveCount(0);
    await checkAccessibility(page);
  });
});

test.describe("Almoxarifado: quem só consulta @inventory-us4", () => {
  test("vê a lista, o item e o histórico, e não altera nada", async ({ page }) => {
    await signIn(page, "consulta-estoque@pibls.test");
    await page
      .getByRole("navigation", { name: "Painel" })
      .getByRole("link", { name: "Almoxarifado" })
      .click();
    await expect(itemsTable(page)).toBeVisible();
    await expect(page.getByRole("link", { name: "Novo item" })).toHaveCount(0);
    await checkAccessibility(page);

    await page.goto("/admin/almoxarifado?busca=Papel A4");
    await itemsTable(page).getByRole("link", { name: "Papel A4", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Papel A4" })).toBeVisible();
    await expect(
      page.getByRole("table", { name: "Histórico" }).locator("tbody tr").first(),
    ).toBeVisible();
    for (const name of [
      "Entrada",
      "Saída",
      "Ajuste de contagem",
      "Desativar",
      "Reativar",
      "Excluir",
    ]) {
      await expect(page.getByRole("button", { name, exact: true })).toHaveCount(0);
    }
    await expect(page.getByRole("link", { name: "Editar" })).toHaveCount(0);
    await checkAccessibility(page);
    const itemId = new URL(page.url()).pathname.split("/").pop() ?? "";

    for (const path of ["/admin/almoxarifado/novo", `/admin/almoxarifado/${itemId}/editar`]) {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { name: "Você não tem acesso a esta área" }),
      ).toBeVisible();
    }

    // Um envio feito à mão, com o token da própria sessão, também é recusado (BR-076)
    const token = (await page.context().cookies()).find((cookie) => cookie.name === "XSRF-TOKEN");
    const refused = await page.request.post(`/api/admin/inventory/items/${itemId}/movements`, {
      data: { type: "ENTRADA", quantity: 1 },
      headers: {
        "X-XSRF-TOKEN": decodeURIComponent(token?.value ?? ""),
        Accept: "application/json",
        Origin: new URL(page.url()).origin,
      },
    });
    expect(refused.status()).toBe(403);
  });
});

test.describe("Almoxarifado: aviso de reposição @inventory-us5", () => {
  const SOAP = `Sabonete líquido ${RUN}`;

  test("a saída até o mínimo acende o selo, o aviso no início e o filtro", async ({ page }) => {
    await signIn(page, "almoxarifado@pibls.test");
    await fillNewItem(page, SOAP, 12);
    await expect(page.getByRole("heading", { level: 1, name: SOAP })).toBeVisible();
    const badge = page.getByRole("main").getByText("Repor", { exact: true });
    await expect(badge).toHaveCount(0);

    await page.getByRole("link", { name: "Editar" }).click();
    await page.getByLabel(/^Estoque mínimo/).fill("10");
    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText("Item atualizado.")).toBeVisible();
    await expect(badge).toHaveCount(0);

    await page.getByRole("button", { name: "Saída", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Quantidade", { exact: true }).fill("2");
    await dialog.getByRole("button", { name: "Registrar" }).click();
    await expect(page.getByText("Saída registrada. Saldo: 10 unidades.")).toBeVisible();
    await expect(badge).toBeVisible();

    // O início do painel avisa e leva à lista já filtrada
    await page.getByRole("link", { name: "Início", exact: true }).first().click();
    const card = page.getByRole("link", { name: /precisam? de reposição/ });
    await expect(card).toBeVisible();
    await checkAccessibility(page);
    await card.click();
    await expect(page).toHaveURL(/\/admin\/almoxarifado\?abaixo_do_minimo=1$/);
    const filter = page.getByRole("checkbox", { name: "Só abaixo do mínimo" });
    await expect(filter).toBeChecked();

    await page.getByLabel("Buscar pelo nome").fill(SOAP);
    const row = itemsTable(page).getByRole("row", { name: new RegExp(SOAP) });
    await expect(row).toContainText("Repor");
    await checkAccessibility(page);

    // Desmarcado, o filtro sai do endereço
    await page.getByText("Só abaixo do mínimo").click();
    await expect(filter).not.toBeChecked();
    await expect(page).not.toHaveURL(/abaixo_do_minimo/);
  });
});

test.describe("Almoxarifado: movimentações e planilha @inventory-us6", () => {
  const MOP = `Esfregão ${RUN}`;

  test("quem só consulta filtra as movimentações e baixa a planilha", async ({ browser }) => {
    // Quem gerencia cria o item e registra uma saída
    // O axe pede um contexto próprio por página (`browser.newPage()` não serve)
    const keeperContext = await browser.newContext();
    const keeper = await keeperContext.newPage();
    await signIn(keeper, "almoxarifado@pibls.test");
    await fillNewItem(keeper, MOP, 6);
    await expect(keeper.getByRole("heading", { level: 1, name: MOP })).toBeVisible();
    await keeper.getByRole("button", { name: "Saída", exact: true }).click();
    const dialog = keeper.getByRole("dialog");
    await dialog.getByLabel("Quantidade", { exact: true }).fill("2");
    await dialog.getByLabel(/^Observação/).fill("Faxina do sábado");
    await dialog.getByRole("button", { name: "Registrar" }).click();
    await expect(keeper.getByText("Saída registrada. Saldo: 4 unidades.")).toBeVisible();
    await keeperContext.close();

    const context = await browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();
    await signIn(page, "consulta-estoque@pibls.test");
    await page.goto("/admin/almoxarifado");
    const sections = page.getByRole("navigation", { name: "Seções do almoxarifado" });
    await sections.getByRole("link", { name: "Movimentações" }).click();
    const movements = page.getByRole("table", { name: "Movimentações do almoxarifado" });
    await expect(movements).toBeVisible();

    await page.getByLabel("Item", { exact: true }).fill(MOP);
    await expect(page).toHaveURL(/item=\d+/);
    const rows = movements.locator("tbody tr");
    await expect(rows).toHaveCount(2);

    await page.getByLabel("Tipo").selectOption({ label: "Saída" });
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("Faxina do sábado");
    await expect(rows.first()).toContainText("−2");
    await expect(rows.first()).toContainText("Teste Almoxarifado");
    await page.getByLabel("Quem registrou").selectOption({ label: "Teste Almoxarifado" });
    await expect(rows).toHaveCount(1);
    await checkAccessibility(page);

    // Um período que ainda não chegou não tem nada
    await page.getByLabel("De", { exact: true }).fill("2099-01-01");
    await expect(page.getByText("Nenhuma movimentação neste período.")).toBeVisible();
    await page.getByRole("button", { name: "Limpar filtros" }).click();
    await expect(page).toHaveURL(/\/admin\/almoxarifado\/movimentacoes$/);
    await expect(page.getByLabel("Item", { exact: true })).toHaveValue("");

    // A planilha leva o que a lista filtrada mostra
    await page.goto(`/admin/almoxarifado?busca=${encodeURIComponent(MOP)}`);
    await expect(itemsTable(page)).toBeVisible();
    const waiting = page.waitForEvent("download");
    await page.getByRole("button", { name: "Exportar lista" }).click();
    const download = await waiting;
    expect(download.suggestedFilename()).toMatch(/^almoxarifado-\d{8}\.csv$/);
    const content = readFileSync(await download.path(), "utf8");
    const [header, ...lines] = content.split("\r\n");
    // O arquivo começa com o BOM, para o Excel ler os acentos
    expect(header?.charCodeAt(0)).toBe(0xfeff);
    expect(header?.slice(1)).toBe(
      "Nome;Categoria;Tipo;Unidade;Quantidade;Estoque mínimo;Local;Estado de conservação;Situação;Última movimentação",
    );
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain(
      `${MOP};Copa e cozinha;Material de consumo;Unidade;4;;Despensa da cozinha;;Ativo;`,
    );
    expect(lines[0]).toMatch(/;\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
    expect(lines[1]).toBe("");
    await context.close();
  });
});

test.describe("Almoxarifado: relatório de consumo @inventory-us7", () => {
  const SOAP = `Sabão do fechamento ${RUN}`;

  test("quem só consulta vê o consumo do mês e baixa o PDF e a planilha", async ({ browser }) => {
    // Quem gerencia cria o item, usa duas vezes e repõe uma: só as saídas são consumo
    const keeperContext = await browser.newContext();
    const keeper = await keeperContext.newPage();
    await signIn(keeper, "almoxarifado@pibls.test");
    await fillNewItem(keeper, SOAP, 20);
    await expect(keeper.getByRole("heading", { level: 1, name: SOAP })).toBeVisible();
    for (const [movement, quantity, balance] of [
      ["Saída", "3", "17"],
      ["Entrada", "10", "27"],
      ["Saída", "4", "23"],
    ] as const) {
      await keeper.getByRole("button", { name: movement, exact: true }).click();
      const dialog = keeper.getByRole("dialog");
      await dialog.getByLabel("Quantidade", { exact: true }).fill(quantity);
      await dialog.getByRole("button", { name: "Registrar" }).click();
      await expect(
        keeper.getByText(`${movement} registrada. Saldo: ${balance} unidades.`),
      ).toBeVisible();
      await expect(dialog).toHaveCount(0);
    }
    await keeperContext.close();

    const context = await browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();
    await signIn(page, "consulta-estoque@pibls.test");
    await page.goto("/admin/almoxarifado");
    await page.getByRole("link", { name: "Relatório de consumo" }).click();
    const table = page.getByRole("table", { name: "Consumo por item" });
    const row = table.getByRole("row", { name: new RegExp(SOAP) });
    // O ano inteiro: o total é a última célula
    await expect(row.getByRole("cell").last()).toHaveText("7");

    const month = new Intl.DateTimeFormat("pt-BR", {
      month: "long",
      timeZone: "America/Sao_Paulo",
    }).format(new Date());
    // A marca vem do endereço, que muda um instante depois do clique: `check()` conferiria cedo demais
    const monthBox = page.getByRole("checkbox", { name: month });
    await monthBox.click();
    await expect(monthBox).toBeChecked();
    await expect(page).toHaveURL(/[?&]meses=\d+/);
    await expect(
      page.getByRole("heading", { level: 2, name: new RegExp(`^Consumo de ${month} de`) }),
    ).toBeVisible();
    await expect(row.getByRole("cell")).toHaveText([SOAP, "Copa e cozinha", "Unidade", "7"]);
    await checkAccessibility(page);

    const pdfWaiting = page.waitForEvent("download");
    await page.getByRole("button", { name: "Baixar PDF" }).click();
    const pdf = await pdfWaiting;
    expect(pdf.suggestedFilename()).toMatch(/^consumo-almoxarifado-\d{4}-\d{2}\.pdf$/);
    expect(readFileSync(await pdf.path()).subarray(0, 5).toString()).toBe("%PDF-");

    const csvWaiting = page.waitForEvent("download");
    await page.getByRole("button", { name: "Exportar planilha" }).click();
    const csv = await csvWaiting;
    expect(csv.suggestedFilename()).toMatch(/^consumo-almoxarifado-\d{4}-\d{2}\.csv$/);
    const content = readFileSync(await csv.path(), "utf8");
    expect(content.charCodeAt(0)).toBe(0xfeff);
    expect(content).toContain(`${SOAP};Copa e cozinha;Material de consumo;Unidade;7;7;2\r\n`);

    // No celular a tabela vira cartões, sem rolagem para o lado
    await page.setViewportSize({ width: 360, height: 800 });
    await expect(page.getByRole("list", { name: "Consumo por item" })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
    await checkAccessibility(page);
    await context.close();
  });
});
