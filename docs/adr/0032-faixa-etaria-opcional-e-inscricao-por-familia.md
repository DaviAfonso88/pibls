# ADR-032 — Confraternização: faixa etária opcional e inscrição por família

- **Status:** Aceita
- **Data:** 2026-12-23 (pedido do responsável)
- **Complementa:** ADR-031

## Contexto

Na confraternização da ADR-031, a faixa etária é sempre perguntada, e levar mais gente exige escrever o nome e a idade de cada acompanhante (até 10). Para uma família inteira isso é demorado, e nada lembra a pessoa de levar comida e bebida na medida de quantos vão. Na lista de inscritos, a equipe precisa ver quem fez a inscrição e quantas pessoas da família ela cobre.

## Decisão

**Faixa etária opcional.** `events.party_config` ganha `asks_age_band`. Ligada, abre a escolha das faixas aceitas, como antes; desligada, o formulário não pergunta a idade (nem dos acompanhantes), aceita todas e descarta o que vier no pedido.

**Inscrição por família.** `party_config` ganha `accepts_family`. Com ela, a pessoa escolhe entre inscrição individual (com acompanhantes, se o evento aceitar) e para a família. Na da família:

- informa só a quantidade de pessoas, de 2 a 30, contando com ela (`party.family_size`, BR-110). Os nomes não são pedidos, e acompanhante enviado junto é descartado;
- a quantidade vai para `event_registrations.party_people`: conta no limite de pessoas (BR-104) e multiplica o Pix quando o valor é por pessoa;
- o formulário avisa, junto da contribuição, para levar uma quantidade compatível com o número de pessoas. A confirmação repete o aviso, e o lembrete do WhatsApp da própria pessoa traz o tamanho da família. É um aviso, não um bloqueio.

**Inscritos.** Na lista, no PDF e no CSV da confraternização, a coluna do nome passa a se chamar "Quem fez a inscrição", e entra a coluna "Pessoas da família", vazia na inscrição individual. O valor fica nas respostas cifradas (`familia`), como as outras colunas.

**Compatibilidade.** Sem migration: os campos novos ficam no JSON que já existe. Configuração gravada antes desta ADR vale como `asks_age_band = true` e `accepts_family = false`, ou seja, nada muda nos eventos existentes até alguém editar.

## Alternativas consideradas

- **Pedir o nome de cada pessoa da família:** é o que os acompanhantes já fazem, e coleta dado pessoal de mais gente, inclusive crianças, sem necessidade.
- **Exigir uma quantidade mínima de itens por pessoa:** cada item rende de um jeito, e uma regra fixa barraria inscrições legítimas. O pedido foi de aviso.
- **Coluna própria no banco para o tamanho da família:** `party_people` já guarda o total, e a lista de inscritos já lê as respostas.

## Consequências

- *Positivas:* inscrição de família em um passo, com menos dado pessoal; o limite de pessoas e o Pix por pessoa seguem certos.
- *Negativas:* a equipe não sabe os nomes nem as idades de quem vem com a família.
- *A observar:* o estoque mostra o total de pessoas de cada inscrição, sem dizer se são família ou acompanhantes; essa distinção está na lista de inscritos.
