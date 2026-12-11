import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { expectNoA11yViolations } from "../../../../test/axe";
import { mockAdminDefaults, mockMe, renderAdmin, userFixture } from "../../../../test/admin";
import { resetQueryCache, useSnapshots } from "../../../../test/fixtures";
import { server } from "../../../../test/server";
import { itemFixture, listEnvelope, movementEnvelopeList } from "./fixtures";

/* A lista do almoxarifado (spec 002, US1; contracts/admin-screens.md §1). */

const NBSP = String.fromCharCode(0x00a0);

const ITEMS = [
  itemFixture({
    id: 2,
    name: "Cadeira plástica",
    category: "MOBILIARIO",
    kind: "PATRIMONIO",
    unit: "UNIDADE",
    quantity: 1,
    minimum_quantity: null,
    location: null,
    is_active: false,
  }),
  itemFixture({ id: 1 }),
];

beforeEach(() => {
  resetQueryCache();
  window.localStorage.clear();
  useSnapshots();
  mockAdminDefaults();
  mockMe(userFixture("ALMOXARIFADO"));
});

/** O resumo do topo pede só o total, com uma linha por página: não é a lista. */
const isCount = (request: Request) => new URL(request.url).searchParams.get("per_page") === "1";

/** Registra os endereços pedidos pela lista e responde com a lista dada. */
function mockList(items = ITEMS, meta: Parameters<typeof listEnvelope>[1] = {}) {
  const requests: URLSearchParams[] = [];
  server.use(
    http.get("*/api/admin/inventory/items", ({ request }) => {
      if (!isCount(request)) requests.push(new URL(request.url).searchParams);
      return HttpResponse.json(listEnvelope(items, meta));
    }),
  );
  return requests;
}

async function open(path = "/admin/almoxarifado") {
  const view = renderAdmin(path);
  await screen.findByRole("heading", { level: 1, name: "Almoxarifado" });
  return view;
}

describe("/admin/almoxarifado", () => {
  it("mostra os itens com categoria, local, quantidade com a unidade, mínimo e situação, e é acessível", async () => {
    mockList();
    const { container } = await open();

    const table = await screen.findByRole("table", { name: "Itens do almoxarifado" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual(["Item", "Categoria", "Local", "Em estoque", "Mínimo", "Situação"]);
    const [, chair, cup] = within(table).getAllByRole("row");
    const cells = (row: HTMLElement | undefined) =>
      within(row as HTMLElement)
        .getAllByRole("cell")
        .map((cell) => cell.textContent);
    // A categoria também está sob o nome: é onde ela aparece quando a tabela é estreita e a coluna some
    expect(cells(chair)).toEqual([
      "Cadeira plásticaMobiliário",
      "Mobiliário",
      "—",
      `1${NBSP}unidade`,
      "—",
      "Inativo",
    ]);
    expect(cells(cup)).toEqual([
      "Copo plástico 200 mlDescartáveis",
      "Descartáveis",
      "Despensa da cozinha",
      `30${NBSP}pacotes`,
      "10",
      "Ativo",
    ]);
    expect(within(table).getByRole("link", { name: "Cadeira plástica" })).toHaveAttribute(
      "href",
      "/admin/almoxarifado/2",
    );
    // Abaixo de `md` os mesmos itens viram linhas compactas
    expect(
      within(screen.getByRole("list", { name: "Itens do almoxarifado" })).getAllByRole("listitem"),
    ).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Novo item" })).toHaveAttribute(
      "href",
      "/admin/almoxarifado/novo",
    );

    await expectNoA11yViolations(container);
  });

  it("quem só consulta não vê o botão de novo item", async () => {
    mockMe(userFixture("PASTORAL", { permissions: ["estoque.read"] }));
    mockList();
    await open();

    await screen.findByRole("table");
    expect(screen.queryByRole("link", { name: "Novo item" })).toBeNull();
  });

  it("sem permissão do estoque mostra a tela de sem acesso e não pede a lista", async () => {
    mockMe(userFixture("PASTORAL"));
    const requests = mockList();
    renderAdmin("/admin/almoxarifado");

    expect(
      await screen.findByRole("heading", { name: "Você não tem acesso a esta área" }),
    ).toBeVisible();
    expect(requests).toHaveLength(0);
  });

  it("lê os filtros do endereço, em pt-BR, e os manda para a API", async () => {
    const requests = mockList();
    await open(
      "/admin/almoxarifado?busca=copo&categoria=DESCARTAVEIS&tipo=CONSUMO&local=Sal%C3%A3o+social&situacao=inativos&pagina=2",
    );
    await screen.findByRole("table");

    expect(Object.fromEntries(requests.at(-1) ?? [])).toEqual({
      q: "copo",
      category: "DESCARTAVEIS",
      kind: "CONSUMO",
      location: "Salão social",
      status: "inactive",
      page: "2",
    });
    expect(screen.getByRole("searchbox", { name: "Buscar pelo nome" })).toHaveValue("copo");
    expect(screen.getByRole("combobox", { name: "Categoria" })).toHaveValue("DESCARTAVEIS");
    expect(screen.getByRole("combobox", { name: "Tipo" })).toHaveValue("CONSUMO");
    expect(screen.getByRole("combobox", { name: "Local" })).toHaveValue("Salão social");
    expect(screen.getByRole("combobox", { name: "Situação" })).toHaveValue("inativos");
  });

  it("ignora valor desconhecido no endereço", async () => {
    const requests = mockList();
    await open("/admin/almoxarifado?categoria=COMIDA&tipo=x&situacao=apagados&pagina=-1");
    await screen.findByRole("table");

    expect(Object.fromEntries(requests.at(-1) ?? [])).toEqual({});
  });

  it("escolher um filtro e digitar na busca atualizam o endereço e voltam à primeira página", async () => {
    mockList();
    const user = userEvent.setup();
    const { router } = await open("/admin/almoxarifado?pagina=2");
    await screen.findByRole("table");

    await user.selectOptions(screen.getByRole("combobox", { name: "Situação" }), "todos");
    expect(router.state.location.search).toBe("?situacao=todos");

    await user.type(screen.getByRole("searchbox", { name: "Buscar pelo nome" }), "plastico");
    await waitFor(() =>
      expect(router.state.location.search).toBe("?busca=plastico&situacao=todos"),
    );
  });

  it("apagar a busca e escolher um filtro em seguida não traz a busca antiga de volta", async () => {
    mockList();
    const user = userEvent.setup();
    const { router } = await open("/admin/almoxarifado?busca=cafe");
    await screen.findByRole("table");

    await user.clear(screen.getByRole("searchbox", { name: "Buscar pelo nome" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Categoria" }), "MOBILIARIO");

    await waitFor(() => expect(router.state.location.search).toBe("?categoria=MOBILIARIO"));
  });

  it("pagina pelo endereço", async () => {
    mockList(ITEMS, { total: 40, last_page: 2 });
    await open("/admin/almoxarifado?tipo=CONSUMO");

    expect(await screen.findByRole("link", { name: "Página 2" })).toHaveAttribute(
      "href",
      "/admin/almoxarifado?tipo=CONSUMO&pagina=2",
    );
  });

  it("vazio sem filtro convida a cadastrar o primeiro item", async () => {
    mockList([]);
    await open();

    expect(await screen.findByText("Nenhum item cadastrado ainda.")).toBeVisible();
    expect(screen.getByRole("link", { name: "Cadastrar o primeiro item" })).toHaveAttribute(
      "href",
      "/admin/almoxarifado/novo",
    );
  });

  it("vazio com filtro oferece limpar os filtros", async () => {
    mockList([]);
    const user = userEvent.setup();
    const { router } = await open("/admin/almoxarifado?busca=sofa");

    expect(await screen.findByText("Nenhum item encontrado com esses filtros.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Limpar filtros" }));

    expect(router.state.location.search).toBe("");
    expect(screen.getByRole("searchbox", { name: "Buscar pelo nome" })).toHaveValue("");
  });

  it("mostra o erro com 'Tentar novamente'", async () => {
    let calls = 0;
    server.use(
      http.get("*/api/admin/inventory/items", ({ request }) => {
        if (isCount(request)) return HttpResponse.json(listEnvelope(ITEMS));
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              {
                error: {
                  code: "INTERNAL_ERROR",
                  message: "Algo deu errado.",
                  details: [],
                  traceId: "t",
                },
              },
              { status: 500 },
            )
          : HttpResponse.json(listEnvelope(ITEMS));
      }),
    );
    const user = userEvent.setup();
    await open();

    expect(await screen.findByText("Não foi possível carregar o almoxarifado.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Tentar novamente" }));

    expect(await screen.findByRole("table")).toBeVisible();
  });
});

describe("resumo no topo da lista", () => {
  const overview = () => screen.findByRole("region", { name: "Resumo do estoque" });

  it("BR-099 conta os itens ativos, os que faltam repor e o movimento do mês, e leva a cada um", async () => {
    const asked: URLSearchParams[] = [];
    server.use(
      http.get("*/api/admin/inventory/items", ({ request }) =>
        HttpResponse.json(listEnvelope(ITEMS, { total: isCount(request) ? 1234 : 2 })),
      ),
      http.get("*/api/admin/inventory/summary", () =>
        HttpResponse.json({ data: { below_minimum_count: 3 } }),
      ),
      http.get("*/api/admin/inventory/movements", ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        const list = movementEnvelopeList([], []);
        return HttpResponse.json({ ...list, meta: { ...list.meta, total: 42 } });
      }),
    );
    // Com filtro na lista, os números continuam sendo os do estoque inteiro
    await open("/admin/almoxarifado?busca=copo");
    const region = within(await overview());

    expect(await region.findByRole("link", { name: /^Itens ativos\s*1\.234/ })).toHaveAttribute(
      "href",
      "/admin/almoxarifado",
    );
    expect(await region.findByRole("link", { name: /^Para repor\s*3/ })).toHaveAttribute(
      "href",
      "/admin/almoxarifado?abaixo_do_minimo=1",
    );
    const movements = await region.findByRole("link", { name: /^Movimentações no mês\s*42/ });
    expect(movements.getAttribute("href")).toMatch(
      /^\/admin\/almoxarifado\/movimentacoes\?de=\d{4}-\d{2}-01$/,
    );
    expect(asked[0]?.get("from")).toMatch(/^\d{4}-\d{2}-01$/);
    expect(asked[0]?.get("per_page")).toBe("1");
  });

  it("uma falha nos números não derruba a lista", async () => {
    mockList();
    await open();

    expect(
      await within(await overview()).findByRole("link", { name: /Para repor\s*indisponível/ }),
    ).toBeVisible();
    expect(await screen.findByRole("table", { name: "Itens do almoxarifado" })).toBeVisible();
  });
});

describe("filtros no celular", () => {
  it("o botão diz quantos filtros recolhidos estão em uso e os abre", async () => {
    mockList();
    const user = userEvent.setup();
    // A busca e "Só abaixo do mínimo" ficam à vista: não entram na conta
    await open(
      "/admin/almoxarifado?busca=copo&categoria=DESCARTAVEIS&tipo=CONSUMO&abaixo_do_minimo=1",
    );

    const toggle = screen.getByRole("button", { name: /^Filtros/ });
    expect(toggle).toHaveTextContent("2 em uso");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    const fields = document.getElementById(toggle.getAttribute("aria-controls") ?? "");
    expect(fields).toContainElement(screen.getByRole("combobox", { name: "Categoria" }));
    expect(fields).toHaveClass("max-md:hidden");

    await user.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(fields).not.toHaveClass("max-md:hidden");
  });

  it("sem filtro em uso, não oferece limpar", async () => {
    mockList();
    await open();
    await screen.findByRole("table");

    expect(screen.queryByRole("button", { name: "Limpar filtros" })).not.toBeInTheDocument();
  });
});

/** O que `saveBlob` faz no navegador: o link temporário clicado, com o nome do arquivo. */
function captureDownloads(): string[] {
  const names: string[] = [];
  URL.createObjectURL = vi.fn(() => "blob:teste");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    names.push(this.download);
  });
  return names;
}

describe("exportar a lista e ver as movimentações", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ["quem gerencia", ["estoque.read", "estoque.write"]],
    ["quem só consulta", ["estoque.read"]],
  ])("%s baixa a planilha com os filtros da tela, sem a página", async (_, permissions) => {
    mockMe(userFixture("ALMOXARIFADO", { permissions }));
    mockList();
    const downloads = captureDownloads();
    const asked: URLSearchParams[] = [];
    server.use(
      http.get("*/api/admin/inventory/items/export.csv", ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return new HttpResponse("Nome\r\n", {
          headers: {
            "Content-Type": "text/csv; charset=UTF-8",
            "Content-Disposition": 'attachment; filename="almoxarifado-20261130.csv"',
          },
        });
      }),
    );
    const user = userEvent.setup();
    await open(
      "/admin/almoxarifado?busca=copo&categoria=DESCARTAVEIS&situacao=todos&abaixo_do_minimo=1&pagina=2",
    );

    await user.click(screen.getByRole("button", { name: "Exportar lista" }));

    expect(await screen.findByText("Planilha exportada.")).toBeInTheDocument();
    expect(downloads).toEqual(["almoxarifado-20261130.csv"]);
    expect(Object.fromEntries(asked.at(-1) ?? [])).toEqual({
      q: "copo",
      category: "DESCARTAVEIS",
      status: "all",
      below_minimum: "1",
    });
  });

  it("mostra a recusa do servidor quando o limite de exportações estoura", async () => {
    mockList();
    const downloads = captureDownloads();
    const message = "Muitas tentativas. Aguarde alguns minutos e tente de novo.";
    server.use(
      http.get("*/api/admin/inventory/items/export.csv", () =>
        HttpResponse.json(
          { error: { code: "TOO_MANY_REQUESTS", message, details: [], traceId: "t-429" } },
          { status: 429 },
        ),
      ),
    );
    const user = userEvent.setup();
    await open();

    await user.click(screen.getByRole("button", { name: "Exportar lista" }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(downloads).toEqual([]);
  });

  it("as abas levam às movimentações e ao relatório, e marcam a tela aberta", async () => {
    mockList();
    await open();

    const tabs = within(screen.getByRole("navigation", { name: "Seções do almoxarifado" }));
    expect(tabs.getByRole("link", { name: "Itens" })).toHaveAttribute("aria-current", "page");
    const movements = tabs.getByRole("link", { name: "Movimentações" });
    expect(movements).toHaveAttribute("href", "/admin/almoxarifado/movimentacoes");
    expect(movements).not.toHaveAttribute("aria-current");
    expect(tabs.getByRole("link", { name: "Relatório de consumo" })).toHaveAttribute(
      "href",
      "/admin/almoxarifado/relatorio",
    );
  });
});
