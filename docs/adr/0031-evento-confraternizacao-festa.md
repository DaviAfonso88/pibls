# ADR-031 — Evento de confraternização (modelo `FESTA`) com estoque de itens e contribuição por Pix

- **Status:** Aceita
- **Data:** 2026-12-16 (pedido do responsável)

## Contexto

O site da Juventude SALT (saltweb) tem um formulário de inscrição para festas que a igreja quer também no pibls.com: a pessoa diz a faixa etária, se é membro ou convidado, quem vai com ela e como contribui (levando itens de uma lista de comidas, bebidas e outros, com quantidade; com um valor simbólico por Pix; os dois; ou "não consigo contribuir agora"). O evento controla quanto falta de cada item, e a equipe pode repor ou retirar unidades.

O formulário dinâmico do pibls (`form_schema`, BR-031) não cobre isso: não tem lista de itens com estoque, nem acompanhantes, nem vagas por forma de contribuição. As respostas ficam cifradas (ADR-016), o que impede contar o estoque em SQL a partir delas. E o RF-D05 deixou pagamento fora do escopo.

## Decisão

**Modelo do formulário.** `events.form_model` passa a valer `PADRAO` (o formulário dinâmico de sempre) ou `FESTA`. Na confraternização:

- o formulário é fixo: nome e telefone (sempre pedidos, base da duplicidade, BR-022, e do lembrete), e-mail se o evento pedir, faixa etária, membro ou convidado (e quem convidou), acompanhantes e a contribuição. Não há perguntas dinâmicas;
- as regras ficam em `events.party_config`: Pix ligado ou não (valor, vagas, valor por pessoa), "Não consigo contribuir agora" ligado ou não, faixas etárias aceitas, limite de pessoas (contando acompanhantes) e acompanhantes por inscrição (0 a 10);
- o modelo só muda enquanto o evento não tem inscrições (BR-109).

**Estoque.** Os itens ficam em `event_party_items` (nome único no evento, categoria `COMIDA`/`BEBIDA`/`OUTROS`, total de unidades). O que cada inscrição leva fica em `event_registration_items` (inscrição, item, unidades), sem dado pessoal; `event_registrations` ganha `party_people` e `party_pix_cents`. O que resta é o total menos as escolhas, calculado com três consultas agregadas. A inscrição confere as unidades, as vagas por Pix e as vagas de pessoas sob o mesmo `SELECT … FOR UPDATE` da linha do evento que já garante as vagas (BR-021, BR-104). Cancelar a inscrição (BR-034) apaga as escolhas em cascata e devolve tudo.

**Reabastecer.** Acrescenta unidades ao total ou retira só as livres (BR-106), sob a mesma trava, com auditoria `event.stock_added` / `event.stock_removed` (item e totais, sem quem escolheu). O item já escolhido não sai da lista (BR-107); renomear e mudar o total pelo formulário do evento são livres, e o estoque mostra o excedente quando o total fica abaixo do escolhido.

**Respostas.** A escolha também é gravada nas respostas cifradas, no formato de sempre (`[{key, label, type, value}]`), com o texto que a equipe lê (faixa etária, participante, contribuição, acompanhantes). A lista de inscritos, o PDF e o CSV mostram essas colunas no lugar das perguntas.

**Pix.** É informativo: a tela de confirmação mostra o valor e a chave Pix das configurações (CAP-18), e a pessoa envia o comprovante pelo WhatsApp. O site não registra pagamento, parcela nem atraso: o RF-D05 continua valendo.

**Permissões.** Nenhuma chave nova. Ver o estoque (que traz nomes e telefones) é de quem lê os inscritos do evento (`eventos.inscricoes.read[.own]`); reabastecer e editar os itens, de quem altera o evento (`eventos.write[.own]`). O escopo do ministério é o de sempre (BR-030).

## Alternativas consideradas

- **Itens e escolhas dentro de `form_config`/respostas em JSON, como no saltweb:** as respostas do pibls são cifradas, então o estoque exigiria decifrar todas as inscrições a cada consulta e a cada nova inscrição; o vínculo por nome também quebraria ao renomear um item.
- **Um tipo de campo novo no `form_schema` ("lista de itens com estoque"):** misturaria regra de estoque, acompanhantes e Pix num construtor genérico, com muitas combinações sem sentido.
- **Usar o almoxarifado (`Inventory`, ADR-029) para os itens:** o almoxarifado é patrimônio e material da igreja, com histórico permanente; os itens da festa são promessas de cada inscrição, que vencem com o evento.
- **Registrar pagamento do Pix (parcelas, baixa, atrasos), como no saltweb:** contraria o RF-D05 e traria dado financeiro por pessoa sem decisão do responsável.
- **Permissões próprias de estoque de evento:** não foi pedido; as de eventos já cobrem quem precisa.
- **Lançar e editar inscrições pelo painel, como no saltweb:** fora do pedido; pode vir numa ADR futura.

## Consequências

- *Positivas:* a igreja ganha a festa com controle de itens sem dependência nova, sem dado pessoal fora das colunas que já existiam e sem mudar o comportamento dos eventos padrão.
- *Negativas:* dois modelos de formulário para manter; o formulário público da festa pesa mais (fica num chunk próprio, carregado só nos eventos `FESTA`).
- *A observar:* o limite de pessoas da festa (`max_people`) é separado das vagas por inscrição (`max_spots`); o painel explica a diferença. Itens com nome muito parecido ("Refri" e "Refrigerante") não são barrados.
