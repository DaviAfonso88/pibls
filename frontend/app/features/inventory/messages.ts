/**
 * Textos das telas do almoxarifado (contracts/admin-screens.md). Fora de `~/shared/messages` porque só o painel os usa
 * (orçamento de bundle, RNF-05).
 */

import { formatInteger } from "~/shared/format";

/**
 * Textos exatos das regras de negócio (architecture.md → Business Rules), os mesmos de `backend/lang/pt_BR/business.php`.
 * Um teste confere cada um contra aquele arquivo. O servidor é a validação final.
 */
export const inventoryRuleMessages = {
  duplicateName: "Já existe um item com este nome.", // BR-090
  duplicateInactiveName:
    "Já existe um item inativo com este nome. Reative-o em vez de cadastrar outro.", // BR-090
  positiveQuantity: "Informe uma quantidade inteira maior que zero.", // BR-092
  nothingToAdjust: "A quantidade contada é igual ao saldo atual. Não há o que ajustar.", // BR-092
  insufficientStock: "Saldo insuficiente: há N em estoque.", // BR-093
  stockLimit: "O saldo não pode passar de 999.999.", // BR-093
  noteLength: "A observação pode ter no máximo 500 caracteres.", // BR-094
  adjustmentNote: "Explique o motivo do ajuste.", // BR-094
  inactiveItem: "Este item está inativo. Reative-o para movimentar.", // BR-095
  itemHasStock: "Zere o saldo com uma saída ou um ajuste antes de desativar o item.", // BR-096
  editConflict:
    "Este item foi alterado por outra pessoa enquanto você editava. Recarregue para ver a versão atual.", // BR-097
  restockBadge: "Repor", // BR-099
  restockCount: "N itens precisam de reposição", // BR-099
  conservationOnlyAssets: "O estado de conservação vale só para patrimônio.", // BR-100
  itemHasMovements:
    "Este item já tem movimentações e não pode ser excluído. Use a desativação para tirá-lo da lista.", // BR-102
} as const;

export const inventoryMessages = {
  title: "Almoxarifado",
  subtitle: "Materiais e patrimônio da igreja",
  /** As abas do almoxarifado. */
  sections: {
    label: "Seções do almoxarifado",
    items: "Itens",
    movements: "Movimentações",
    consumption: "Relatório de consumo",
  },
  newItem: "Novo item",
  exportList: "Exportar lista",
  exportDone: "Planilha exportada.",
  exportFailed: "Não foi possível exportar a lista.",
  notAvailableName: "—",

  /** Os números no topo da lista: cada um leva ao que ele conta. */
  overview: {
    label: "Resumo do estoque",
    activeItems: "Itens ativos",
    activeItemsAction: "Ver todos",
    restock: "Para repor",
    restockAction: "Ver o que falta",
    movements: "Movimentações no mês",
    movementsAction: "Ver entradas e saídas",
    unavailable: "indisponível",
  },

  filters: {
    toggle: "Filtros",
    active: (total: number): string => (total === 1 ? "1 em uso" : `${total} em uso`),
    clear: "Limpar filtros",
  },

  /** O cartão do início do painel (BR-099). */
  restockCard: (total: number): string =>
    total === 1
      ? "1 item precisa de reposição"
      : inventoryRuleMessages.restockCount.replace("N", String(total)),
  restockCardAction: "Ver no almoxarifado",

  badges: {
    restock: inventoryRuleMessages.restockBadge,
    inactive: "Inativo",
    inactiveUser: "(inativo)",
  },

  list: {
    search: "Buscar pelo nome",
    category: "Categoria",
    kind: "Tipo",
    location: "Local",
    status: "Situação",
    statusOptions: { ativos: "Ativos", inativos: "Inativos", todos: "Todos" },
    allCategories: "Todas",
    allKinds: "Todos",
    allLocations: "Todos",
    belowMinimum: "Só abaixo do mínimo",
    columns: {
      name: "Item",
      category: "Categoria",
      location: "Local",
      quantity: "Em estoque",
      minimum: "Mínimo",
      status: "Situação",
    },
    active: "Ativo",
    caption: "Itens do almoxarifado",
    empty: "Nenhum item cadastrado ainda.",
    createFirst: "Cadastrar o primeiro item",
    emptyFiltered: "Nenhum item encontrado com esses filtros.",
    loadError: "Não foi possível carregar o almoxarifado.",
  },

  form: {
    newTitle: "Novo item",
    editTitle: (name: string): string => `Editar ${name}`,
    backToItem: "Voltar para o item",
    identification: "O que é",
    stock: "Quanto existe",
    more: "Mais detalhes",
    name: "Nome",
    category: "Categoria",
    choose: "Escolha…",
    kind: "Tipo",
    unit: "Unidade",
    initialQuantity: "Quantidade inicial",
    initialQuantityHint:
      "Quanto existe hoje. Depois, a quantidade muda só por entrada, saída ou ajuste.",
    minimumQuantity: "Estoque mínimo",
    minimumQuantityHint: "Quando o saldo chegar a este número, o item aparece como “Repor”.",
    location: "Local",
    locationPlaceholder: "Ex.: Almoxarifado, prateleira 2…",
    conservation: "Estado de conservação",
    notes: "Observações",
    currentQuantity: (quantity: string): string => `Quantidade atual: ${quantity}`,
    unitChangeWarning:
      "A quantidade não é convertida. Se precisar, registre um ajuste de contagem.",
    save: "Salvar",
    saving: "Salvando…",
    cancel: "Cancelar",
    created: "Item cadastrado.",
    updated: "Item atualizado.",
    reload: "Recarregar",
    reloadTitle: "Recarregar o item?",
    reloadBody: "O que você digitou será descartado.",
    seeInactive: "Ver item inativo",
    nameLength: "O nome precisa ter de 2 a 120 caracteres.",
    locationLength: "O local pode ter no máximo 120 caracteres.",
    notesLength: "As observações podem ter no máximo 1.000 caracteres.",
    wholeNumber: "Informe um número inteiro de 0 a 999.999.",
  },

  detail: {
    quantity: "Em estoque",
    category: "Categoria",
    kind: "Tipo",
    minimum: "Estoque mínimo",
    location: "Local",
    conservation: "Estado de conservação",
    notes: "Observações",
    createdBy: (name: string, when: string): string => `Cadastrado por ${name} em ${when}`,
    updatedBy: (name: string, when: string): string => `Última alteração por ${name} em ${when}`,
    edit: "Editar",
    deactivate: "Desativar",
    deactivateTitle: (name: string): string => `Desativar ${name}?`,
    deactivateBody: "O item sai da lista e não aceita movimentações. Você pode reativá-lo depois.",
    deactivated: "Item desativado.",
    reactivate: "Reativar",
    reactivated: "Item reativado.",
    remove: "Excluir",
    removeTitle: (name: string): string => `Excluir ${name}?`,
    removeBody:
      "Use só para um item cadastrado por engano. O item e o histórico dele são apagados, e não dá para desfazer.",
    removed: "Item excluído.",
    entry: "Entrada",
    exit: "Saída",
    adjustment: "Ajuste de contagem",
    reactivateToMove: "Reative o item para movimentar.",
    notFound: "Item não encontrado",
    backToList: "Voltar para a lista",
    loadError: "Não foi possível carregar o item.",
  },

  history: {
    title: "Histórico",
    subtitle: "Tudo o que aconteceu com este item, do mais recente para o mais antigo.",
    columns: {
      when: "Data e hora",
      type: "O que houve",
      quantity: "Quantidade",
      balance: "Saldo",
      details: "Detalhes",
      actor: "Quem fez",
    },
    created: "Cadastrou o item",
    balance: (before: string, after: string): string => `de ${before} para ${after}`,
    changed: (field: string, before: string, after: string): string =>
      `Alterou ${field}: ${before} → ${after}`,
    quoted: (value: string): string => `“${value}”`,
    emptyValue: "vazio",
    loadError: "Não foi possível carregar o histórico.",
    fields: {
      name: "Nome",
      category: "Categoria",
      kind: "Tipo",
      unit: "Unidade",
      location: "Local",
      minimum_quantity: "Estoque mínimo",
      conservation_state: "Estado de conservação",
      notes: "Observações",
    },
  },

  movement: {
    titles: {
      ENTRADA: "Registrar entrada",
      SAIDA: "Registrar saída",
      AJUSTE: "Ajuste de contagem",
    },
    currentBalance: (quantity: string): string => `Saldo atual: ${quantity}`,
    quantity: "Quantidade",
    countedQuantity: "Quantidade contada",
    balanceAfter: (quantity: string): string => `Saldo depois: ${quantity}`,
    difference: (difference: string): string => `${difference} em relação ao saldo`,
    note: "Observação",
    noteHint: "Não registre dados pessoais (telefone, endereço, documento).",
    notePlaceholder: "Ex.: Culto de domingo, Ministério Infantil, compra na papelaria…",
    submit: "Registrar",
    submitting: "Registrando…",
    cancel: "Cancelar",
    countedWholeNumber: "Informe um número inteiro de 0 a 999.999.",
    done: {
      ENTRADA: (balance: string): string => `Entrada registrada. Saldo: ${balance}.`,
      SAIDA: (balance: string): string => `Saída registrada. Saldo: ${balance}.`,
      AJUSTE: (balance: string): string => `Ajuste registrado. Saldo: ${balance}.`,
    },
  },

  movements: {
    title: "Movimentações",
    subtitle: "Tudo o que entrou e saiu do estoque, do mais recente para o mais antigo.",
    from: "De",
    to: "Até",
    type: "Tipo",
    item: "Item",
    actor: "Quem registrou",
    allTypes: "Todos",
    allActors: "Todos",
    columns: {
      when: "Data e hora",
      item: "Item",
      type: "Tipo",
      quantity: "Quantidade",
      balanceAfter: "Saldo depois",
      note: "Observação",
      actor: "Quem registrou",
    },
    caption: "Movimentações do almoxarifado",
    empty: "Nenhuma movimentação neste período.",
    itemHint: "Escolha um nome da lista.",
    periodError: "A data final precisa ser igual ou depois da inicial.",
    fixPeriod: "Ajuste o período para ver as movimentações.",
    loadError: "Não foi possível carregar as movimentações.",
  },

  /** O fechamento do período: quanto se usou de cada item (BR-101). */
  consumption: {
    title: "Relatório de consumo",
    subtitle: "Quanto foi usado de cada item no período.",
    year: "Ano",
    months: "Meses",
    monthsHint: "Sem marcar nenhum, o relatório cobre o ano inteiro.",
    wholeYear: "Ver o ano inteiro",
    heading: (period: string): string => `Consumo de ${period}`,
    summary: (items: number, withdrawals: number): string =>
      `${formatInteger(items)} ${items === 1 ? "item" : "itens"} com consumo · ` +
      `${formatInteger(withdrawals)} ${withdrawals === 1 ? "saída registrada" : "saídas registradas"}`,
    columns: { item: "Item", category: "Categoria", unit: "Unidade", total: "Total usado" },
    caption: "Consumo por item",
    rule: "O consumo é a soma das saídas registradas. Entradas e ajustes de contagem não entram.",
    empty: "Nenhuma saída neste período.",
    loadError: "Não foi possível carregar o relatório.",
    downloadPdf: "Baixar PDF",
    downloadCsv: "Exportar planilha",
    pdfTitle: "Relatório de consumo do almoxarifado",
    periodLine: (period: string): string => `Período: ${period}`,
    generatedAt: (when: string): string => `Gerado em ${when}`,
    pdfDone: "PDF gerado.",
    pdfFailed: "Não foi possível gerar o PDF.",
    csvFailed: "Não foi possível exportar o relatório.",
  },
} as const;
