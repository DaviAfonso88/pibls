/**
 * Textos da confraternização no painel (ADR-031): o modelo do formulário, as regras e os itens no cadastro do evento, e a
 * página de estoque com "Reabastecer". Seguem o painel do site da Juventude SALT. As frases de regra (BR-106 a BR-109)
 * vêm do servidor; as daqui são as que a tela confere por conta própria.
 */
export const partyAdminMessages = {
  model: {
    legend: "Modelo do formulário",
    standard: "Padrão",
    standardHint: "Os campos fixos e as perguntas que você montar.",
    party: "Confraternização",
    partyHint:
      "Faixa etária, membro ou convidado, acompanhantes ou família e o que cada pessoa leva (itens, Pix ou nada).",
    locked: "Este evento já tem inscrições; o modelo do formulário não pode mudar.",
    partyNote:
      "A confraternização sempre pede o nome completo e o telefone, que identificam a inscrição e recebem o lembrete.",
  },

  editor: {
    people: "Participantes",
    maxPeople: "Limite de participantes",
    maxPeopleHint: "Total de pessoas, contando acompanhantes e famílias. 0 = sem limite.",
    maxCompanions: "Acompanhantes por inscrição",
    maxCompanionsHint: "0 = cada pessoa faz a própria inscrição. Até 10.",
    asksAgeBand: "Faixas etárias aceitas",
    asksAgeBandHint:
      "Marque para escolher quais faixas podem se inscrever. Desmarcada, o formulário não pergunta a idade e aceita todas.",
    ageBands: "Quem pode se inscrever",
    acceptsFamily: "Aceitar inscrição por família",
    acceptsFamilyHint:
      "Uma pessoa inscreve a família toda e informa só quantas pessoas vão. O formulário avisa para levar uma quantidade compatível com esse número.",
    pixLegend: "Contribuição com Pix (opcional)",
    acceptsPix: "Mostrar no formulário a opção de contribuir com Pix",
    pixAmount: "Valor (R$)",
    pixSlots: "Vagas",
    pixSlotsHint: "Quantas inscrições podem contribuir com Pix.",
    pixPerPerson: "Cobrar o valor de cada pessoa (acompanhantes e família também contam)",
    pixNote:
      "A confirmação mostra a chave Pix das configurações. O site não registra o pagamento: a pessoa envia o comprovante pelo WhatsApp.",
    noContributionLegend: "Quem não pode contribuir",
    acceptsNoContribution: "Mostrar no formulário a opção “Não consigo contribuir agora”",
    acceptsNoContributionHint:
      "Desmarcada, toda inscrição precisa escolher uma contribuição. Quando os itens e as vagas de Pix acabam, o site não aceita novas inscrições até o estoque ser reabastecido.",
    itemsLegend: "Itens para levar",
    itemsHint:
      "Quantidade é o total de unidades que o evento precisa; cada pessoa escolhe quantas leva. Escreva a medida no nome (ex.: “Carne (1 kg)”). Acompanhe em “Estoque”. Item já escolhido não sai da lista: retire as unidades livres no estoque.",
    item: "Item",
    category: "Categoria",
    quantity: "Quantidade",
    chosen: (used: number): string => (used === 1 ? "1 já escolhido" : `${used} já escolhidos`),
    removeItem: (name: string): string => `Remover ${name}`,
    itemNumber: (index: number): string => `item ${index}`,
    addItem: "Adicionar item",
    noItems: "Nenhum item cadastrado.",
  },

  rules: {
    pixAmount: "Informe um valor de R$ 0,01 a R$ 10.000,00.",
    pixSlots: "Informe de 1 a 10.000 vagas.",
    maxPeople: "Informe de 0 a 10.000 participantes.",
    maxCompanions: "Informe de 0 a 10 acompanhantes.",
    ageBands: "Marque pelo menos uma faixa etária.",
    itemName: "Informe o nome do item (até 60 caracteres).",
    itemRepeated: "Já há um item com este nome.",
    itemQuantity: "Informe uma quantidade de 0 a 99.999.",
    itemsMax: "No máximo 60 itens.",
    itemOrPix: "Cadastre ao menos um item ou mostre a opção de contribuir com Pix.",
  },

  stock: {
    link: "Estoque",
    title: "Estoque",
    pageTitle: (event: string): string => `Estoque — ${event}`,
    back: "Voltar ao evento",
    backToRegistrations: "Ver inscritos",
    intro:
      "O que cada pessoa vai levar e quanto ainda resta. Inscrições canceladas devolvem o item ao estoque.",
    loadError: "Não foi possível carregar o estoque.",
    notParty: "Este evento não é uma confraternização.",
    itemsLeft: "Itens que restam",
    itemsLeftHint: (total: number): string => `de ${total} cadastrados`,
    itemsChosen: "Itens escolhidos",
    itemsChosenHint: "unidades de itens",
    pixSlotsLeft: "Vagas de Pix",
    pixSlotsLeftHint: (slots: number): string => `restam de ${slots}`,
    people: "Participantes",
    peopleHint: (limit: number | null, registrations: number): string =>
      limit === null
        ? `${registrations} ${registrations === 1 ? "inscrição" : "inscrições"}`
        : `de ${limit} vagas · ${registrations} ${registrations === 1 ? "inscrição" : "inscrições"}`,
    viewLabel: "Modo de visualização",
    byItem: "Por item",
    byPerson: "Por pessoa",
    chosenOf: (used: number, quantity: number): string =>
      `${used} de ${quantity} ${used === 1 ? "escolhido" : "escolhidos"}`,
    excess: (units: number): string => `${units} a mais`,
    left: (units: number): string => (units === 1 ? "Resta 1" : `Restam ${units}`),
    soldOut: "Esgotado",
    nobody: "Ninguém escolheu ainda.",
    pixSection: "Contribuição com Pix",
    pixCard: "Vagas de Pix",
    noItems: "Nenhum item cadastrado",
    noItemsHint: "Adicione os itens no cadastro do evento.",
    noRegistrations: "Nenhuma inscrição ainda",
    noRegistrationsHint: "Quando alguém se inscrever, aparece aqui.",
    tableCaption: (event: string): string => `O que cada pessoa vai levar em ${event}`,
    columns: {
      number: "Nº",
      name: "Nome",
      phone: "Telefone",
      people: "Pessoas",
      takes: "Vai levar",
      whatsapp: "WhatsApp",
    },
    pixContribution: (value: string): string => `Pix ${value}`,
    noContribution: "Sem contribuição",
    reminder: "Lembrete",
    reminderLabel: (name: string): string => `Enviar lembrete para ${name} pelo WhatsApp`,
    noPhone: "Sem telefone",
    times: (units: number): string => `${units}×`,
  },

  restock: {
    button: "Reabastecer",
    buttonLabel: (item: string): string => `Reabastecer ${item}`,
    title: (item: string): string => `Estoque de ${item}`,
    description: (quantity: number, used: number): string =>
      `Hoje o total é ${quantity}, com ${used} já ${used === 1 ? "escolhido" : "escolhidos"}.`,
    operation: "O que fazer",
    add: "Acrescentar",
    remove: "Retirar",
    unitsAdd: "Unidades a acrescentar",
    unitsRemove: "Unidades a retirar",
    canRemove: (free: number): string => `Dá para retirar até ${free}.`,
    allChosen: "Todas as unidades já foram escolhidas.",
    tooMany: (free: number): string => `Não dá para retirar mais do que está disponível (${free}).`,
    newTotal: "Novo total:",
    freeAfter: (free: number): string => `ficam ${free} disponíveis`,
    missingAfter: (missing: number): string =>
      `ainda faltam ${missing} para cobrir o que já foi escolhido`,
    unitsInvalid: "Informe de 1 a 999 unidades.",
    cancel: "Cancelar",
    saving: "Salvando…",
    saved: "Estoque atualizado.",
  },
} as const;
