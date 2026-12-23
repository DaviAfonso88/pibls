/**
 * Textos da confraternização no site (ADR-031): o formulário, os avisos de esgotado e a confirmação. Seguem o formulário
 * de festas do site da Juventude SALT. As frases de regra (BR-103 a BR-105) são as mesmas do servidor
 * (`lang/pt_BR/business.php`), que é a validação final.
 */
export const partyMessages = {
  peopleFullTitle: "Vagas esgotadas",
  peopleFullText: "Todas as vagas deste evento já foram preenchidas.",
  nothingLeftTitle: "Contribuições esgotadas",
  nothingLeftText:
    "Tudo o que este evento precisava já foi escolhido. Fale com a equipe do evento ou volte mais tarde.",

  shortage: (names: string): string => `Não há mais o suficiente de: ${names}.`,
  shortageSpots: (spots: number): string =>
    `Restam ${spots} ${spots === 1 ? "vaga" : "vagas"} no evento. `,
  shortageHint: "A lista foi atualizada. Confira sua escolha e envie de novo.",

  aboutYou: "Seus dados",
  ageBand: "Sua faixa etária",
  youAre: "Você é",
  member: "Sou membro da PIB",
  guest: "Sou convidado",
  invitedBy: "Quem te convidou?",

  whoGoes: "Quem vai com você",
  registrationFor: "Esta inscrição é",
  individual: "Individual",
  individualHint: "Só você.",
  individualWithCompanions: "Você e, se quiser, acompanhantes.",
  family: "Para a família",
  familyHint: "Uma inscrição só para todos.",
  familyFull: "Não há vagas para uma família.",
  familySize: "Quantas pessoas da família vão?",
  familySizeHint: "Conte com você.",
  familyNoticeTitle: "Pense no tamanho da sua família",
  /** `size` nulo: a pessoa ainda não informou a quantidade. */
  familyNotice: (size: number | null): string =>
    size === null
      ? "Leve uma quantidade compatível com o número de pessoas da sua família."
      : `Vocês são ${size} pessoas. Leve uma quantidade compatível com esse número.`,

  companions: "Acompanhantes",
  companionsIntro: (max: number, spots: number | null): string =>
    `Vai levar alguém? Inclua até ${max} ${max === 1 ? "pessoa" : "pessoas"} na sua inscrição.` +
    (spots === null ? "" : ` Vagas restantes no evento: ${spots}.`),
  companion: (index: number): string => `Acompanhante ${index}`,
  companionName: "Nome completo",
  companionAgeBand: "Faixa etária",
  select: "Selecione",
  remove: "Remover",
  removeCompanion: (index: number): string => `acompanhante ${index}`,
  addCompanion: "Adicionar acompanhante",

  contribution: "Contribuição",
  observation: "Observação",
  canContribute: "Posso contribuir",
  cannotContribute: "Não consigo contribuir agora",
  cannotContributeHint: "Sem problema, venha mesmo assim.",
  howToContribute: "Como deseja contribuir?",
  takeItems: "Levar itens",
  takeItemsHint: "Escolha na lista",
  pixOption: (value: string): string => `Valor simbólico ${value}`,
  perPerson: " por pessoa",
  pixSlots: (slots: number): string =>
    `Contribuição em dinheiro · ${slots} ${slots === 1 ? "vaga" : "vagas"}`,
  pixTotal: (people: number, value: string): string => `Total para ${people} pessoas: ${value}`,
  slotsGone: "Vagas esgotadas",
  both: "Os dois",
  bothHint: (value: string): string => `Levar itens e contribuir com ${value}`,
  bothSlotsGone: "Vagas em dinheiro esgotadas",
  whatToTake: "O que você pode levar?",
  whatToTakeHint:
    "Marque os itens e ajuste a quantidade. A lista é atualizada conforme as inscrições.",
  available: (units: number): string => `${units} disp.`,
  soldOut: "esgotado",
  quantity: "Quantidade",
  quantityOf: (item: string): string => `Quantidade de ${item}`,
  decrease: (item: string): string => `Diminuir ${item}`,
  increase: (item: string): string => `Aumentar ${item}`,

  rules: {
    ageBand: "Selecione a faixa etária.",
    participantType: "Selecione se é membro ou convidado.",
    invitedBy: "Informe quem convidou.",
    contribution: "Selecione o tipo de contribuição.",
    items: "Selecione pelo menos 1 item.",
    familySize: (max: number): string =>
      `Informe quantas pessoas da família vão, contando com você (de 2 a ${max}).`,
    companionName: "Informe o nome do acompanhante.",
    companionsRepeated: "Há acompanhantes com o mesmo nome. Use o nome completo.",
    companionsMax: (max: number): string =>
      max === 0 ? "Este evento não aceita acompanhantes." : `No máximo ${max} acompanhante(s).`,
  },

  successGreeting: (first: string): string => `Obrigado, ${first}.`,
  successNumber: "Guarde o seu número:",
  successWithYou: (names: string): string => `Inscritos com você: ${names}.`,
  successFamily: (size: number): string => `Inscrição da família: ${size} pessoas.`,
  remember: "Não esqueça: você vai levar",
  saveOnWhatsapp: "Salvar no meu WhatsApp",
  saveOnWhatsappHint: (phone: string): string =>
    `Abre a conversa com o seu número (${phone}) com a lista pronta. É só tocar em enviar.`,
  contributionValue: "Contribuição",
  pixTitle: "Pagamento por Pix",
  beneficiary: (name: string): string => `Favorecido: ${name}.`,
  pixAfter:
    "Depois de pagar, envie o comprovante pelo WhatsApp informando seu número de inscrição.",
  nextSteps: "Entraremos em contato pelo WhatsApp informado com as próximas orientações.",
  talkToTeam: "Falar com a equipe",
  talkOnWhatsapp: "Falar no WhatsApp",
  teamMessage: (event: string, number: string, proof: boolean): string =>
    `Olá! Fiz minha inscrição em ${event}${number}${proof ? " e quero enviar o comprovante" : ""}.`,
  keyCaption: "Chave Pix",
  copyKey: "Copiar chave",
  keyCopied: "Chave copiada!",
  keyHint: "Se preferir, toque e segure a chave para copiar.",
  keyCopiedHint: "Agora é só colar no aplicativo do banco.",
  keyFailedHint: "Não foi possível copiar. Toque e segure a chave para copiar.",

  reminder: {
    ownIntro: (event: string, number: string): string =>
      `Lembrete da minha inscrição em *${event}*${number}.`,
    teamIntro: (first: string, event: string, number: string): string =>
      `Oi, ${first}! Aqui é da PIB Lagoa Santa. Passando para lembrar da sua inscrição em *${event}*${number}.`,
    ownItems: "*Fiquei de levar:*",
    teamItems: "*Você ficou de levar:*",
    pix: "*Contribuição:*",
    pixKey: (key: string): string => `Pix: ${key}`,
    companions: "*Acompanhantes:*",
    family: (size: number): string => `*Família:* ${size} pessoas`,
    when: "Quando:",
    where: "Onde:",
    closing: "Esperamos você!",
  },
} as const;
