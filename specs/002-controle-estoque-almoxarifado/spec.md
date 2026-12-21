# Feature Specification: Controle de estoque do almoxarifado

**Feature Branch**: `002-controle-estoque-almoxarifado`  
**Created**: 2026-11-30  
**Status**: Draft  
**Input**: User description: "Controle de estoque do almoxarifado da igreja no painel administrativo: nova página no painel para cadastrar e controlar os materiais e o patrimônio da igreja (papel, caneta, copo plástico, vasilha, cadeira, sofá, produtos de limpeza etc.), com entradas e saídas de quantidade, um papel novo de referência para visualizar e editar o estoque, e registro (log) de quem cadastrou e quem editou cada item ou movimentação. Sistema simples, funcional e fácil de entender, servindo de controle do patrimônio da igreja."

> **Contexto**: esta especificação estende o painel administrativo da spec `001-novo-portal-pibls` (login, menu por permissão, autorização no servidor, provisionamento de usuários fora da aplicação). Ela **não repete** essas regras: só acrescenta a área do almoxarifado. Decisões técnicas (dados, API, telas, ADR) ficam no `/speckit.plan`.
>
> **Princípio da feature**: simples de usar por um voluntário. Um item é uma "coisa que a igreja guarda", com nome, categoria, unidade e quantidade. A quantidade só muda por **movimentação** (entrada, saída ou ajuste), e toda movimentação e toda alteração ficam no histórico com quem fez e quando.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Responsável pelo almoxarifado cadastra e organiza os itens (Priority: P1)

O voluntário responsável pelo almoxarifado entra no painel e vê o novo item de menu "Almoxarifado". Ele cadastra o que a igreja guarda, como resmas de papel, caixas de caneta, pacotes de copo plástico, vasilhas, cadeiras, sofás e produtos de limpeza. Informa a categoria, se é material de consumo ou bem permanente (patrimônio), a unidade, onde fica guardado e a quantidade que existe hoje. Depois encontra qualquer item pela busca e pelos filtros.

**Why this priority**: sem o cadastro dos itens não existe estoque para movimentar nem histórico para consultar. É o MVP da feature.

**Independent Test**: provisionar um usuário com o papel novo de almoxarifado, entrar no painel, cadastrar dez itens variados (consumo e patrimônio), editar um deles e desativar outro com saldo zero. Conferir a lista, a busca e os filtros. Entrar com um usuário de outro papel e conferir que a área não aparece e é recusada pelo endereço direto.

**Acceptance Scenarios**:

1. **Given** um usuário com a permissão de gerenciar o estoque, **When** entra no painel, **Then** vê o item "Almoxarifado" no menu e um atalho para ele no início do painel.
2. **Given** um usuário sem nenhuma permissão do estoque, **When** abre o endereço da área pelo navegador, **Then** vê "Você não tem acesso a esta área" e o sistema recusa qualquer leitura ou alteração do estoque.
3. **Given** o formulário de item novo, **When** o responsável informa nome "Copo plástico 200 ml", categoria "Descartáveis", tipo "Material de consumo", unidade "Pacote", local "Almoxarifado — prateleira 2", quantidade inicial 30 e estoque mínimo 10, **Then** o item aparece na lista com 30 pacotes e o histórico mostra o cadastro e a entrada de saldo inicial, com o nome de quem cadastrou e a data/hora.
4. **Given** um item de patrimônio, **When** o responsável cadastra "Cadeira de plástico branca", categoria "Mobiliário", tipo "Patrimônio", unidade "Unidade", quantidade 120 e estado de conservação "Bom", **Then** o item fica registrado com esses dados.
5. **Given** um item já cadastrado com o nome "Copo plástico 200 ml", **When** alguém tenta cadastrar "copo plastico 200 ML", **Then** o cadastro é recusado com "Já existe um item com este nome.".
6. **Given** a lista do almoxarifado, **When** o responsável busca "copo" ou filtra por categoria, tipo, local ou situação (ativos, inativos), **Then** vê só os itens correspondentes, ordenados por nome, com nome, categoria, quantidade com a unidade, local e situação.
7. **Given** um item cadastrado, **When** o responsável altera o local, a categoria ou o estoque mínimo, **Then** a alteração é gravada e o histórico mostra o que mudou (valor anterior e novo), quem alterou e quando.
8. **Given** o formulário de edição de um item, **When** o responsável tenta mudar a quantidade diretamente, **Then** não encontra esse campo: a quantidade só muda por movimentação (História 2).
9. **Given** um item com saldo zero, **When** o responsável o desativa, **Then** ele sai da lista padrão, aparece no filtro "Inativos", não aceita movimentações e pode ser reativado.
10. **Given** um item com saldo maior que zero, **When** o responsável tenta desativá-lo, **Then** a ação é recusada com "Zere o saldo com uma saída ou um ajuste antes de desativar o item.".
11. **Given** um item cadastrado por engano, sem entrada, saída nem ajuste, **When** o responsável o exclui e confirma, **Then** ele e o histórico dele são apagados e o nome fica livre.
12. **Given** um item com entrada, saída ou ajuste, **When** o responsável tenta excluí-lo, **Then** a ação é recusada com "Este item já tem movimentações e não pode ser excluído. Use a desativação para tirá-lo da lista.".

---

### User Story 2 - Responsável registra entradas, saídas e ajustes de contagem (Priority: P1)

Chegou uma compra de papel, alguém levou 50 copos para o culto, uma vasilha quebrou, ou a contagem da prateleira não bate com o sistema. O responsável abre o item, escolhe "Entrada", "Saída" ou "Ajuste de contagem", informa a quantidade e, se quiser, uma observação ("Compra na papelaria", "Culto de domingo", "Ministério Infantil"). O saldo é atualizado na hora e nunca fica negativo.

**Why this priority**: é o uso do dia a dia. Sem movimentação, o cadastro vira uma lista parada que logo deixa de bater com a realidade.

**Independent Test**: com itens cadastrados, registrar entradas, saídas e ajustes, inclusive uma saída maior que o saldo e duas saídas simultâneas do mesmo item por usuários diferentes. Conferir que o saldo de cada item é sempre igual à soma das movimentações e nunca fica negativo.

**Acceptance Scenarios**:

1. **Given** o item "Papel A4" com 4 resmas, **When** o responsável registra uma entrada de 10 resmas com a observação "Compra de novembro", **Then** o saldo passa a 14 resmas e o histórico mostra a entrada com saldo anterior (4), saldo novo (14), quem registrou e quando.
2. **Given** o item "Copo plástico 200 ml" com 30 pacotes, **When** o responsável registra uma saída de 5 pacotes com a observação "Culto de domingo", **Then** o saldo passa a 25 pacotes.
3. **Given** um item com 3 unidades, **When** alguém tenta registrar uma saída de 5, **Then** a saída é recusada com "Saldo insuficiente: há 3 em estoque." e o saldo continua 3.
4. **Given** um item com 3 unidades e duas pessoas registrando ao mesmo tempo uma saída de 2 cada uma, **When** as duas confirmam, **Then** só uma saída é aceita; a outra recebe "Saldo insuficiente: há 1 em estoque.". O saldo final é 1.
5. **Given** o item "Cadeira de plástico branca" com 120 unidades no sistema e 117 contadas na prateleira, **When** o responsável registra um ajuste de contagem informando 117 e a observação "Inventário de dezembro: 3 quebradas", **Then** o saldo passa a 117 e o histórico mostra o ajuste de −3, com a observação.
6. **Given** um ajuste de contagem, **When** o responsável não informa a observação, **Then** o ajuste é recusado com "Explique o motivo do ajuste.".
7. **Given** um ajuste de contagem, **When** a quantidade contada é igual ao saldo atual, **Then** o ajuste é recusado com "A quantidade contada é igual ao saldo atual. Não há o que ajustar.".
8. **Given** uma entrada ou saída, **When** a quantidade informada é zero, negativa ou não é um número inteiro, **Then** é recusada com "Informe uma quantidade inteira maior que zero.".
9. **Given** uma movimentação já registrada, **When** o responsável procura como editá-la ou excluí-la, **Then** não encontra essa opção: um lançamento errado é corrigido com uma nova movimentação (por exemplo, um ajuste de contagem com a observação "Correção do lançamento de 12/11"), e os dois ficam no histórico.
10. **Given** um item inativo, **When** alguém tenta registrar uma movimentação, **Then** é recusada com "Este item está inativo. Reative-o para movimentar.".

---

### User Story 3 - Cada item mostra quem cadastrou, quem alterou e quem movimentou (Priority: P1)

Sumiu uma caixa de canetas, ou o sofá do salão mudou de lugar. Quem cuida do almoxarifado abre o item e vê o histórico completo, do mais recente para o mais antigo: quem cadastrou, cada alteração de dados (o que mudou, de quê para quê), cada entrada, saída e ajuste, sempre com o nome de quem fez, a data e a hora.

**Why this priority**: o registro de quem fez o quê foi pedido explicitamente e é o que torna o controle confiável para o patrimônio da igreja.

**Independent Test**: com dois usuários do papel de almoxarifado, cadastrar um item com um deles, alterar dados e movimentar com o outro. Abrir o item e conferir que cada linha do histórico tem o autor correto, a data/hora e os detalhes; conferir que nenhuma linha pode ser alterada ou apagada pelo painel.

**Acceptance Scenarios**:

1. **Given** um item, **When** alguém com acesso ao estoque o abre, **Then** vê no topo os dados atuais e "Cadastrado por {nome} em {data, hora}" e "Última alteração por {nome} em {data, hora}".
2. **Given** um item com cadastro, alterações e movimentações, **When** o histórico é aberto, **Then** mostra todas as ocorrências do mais recente para o mais antigo, cada uma com tipo, autor, data/hora e detalhes:
   - cadastro: dados iniciais;
   - alteração de dados: cada campo alterado, com valor anterior e novo;
   - entrada, saída ou ajuste: quantidade, saldo anterior, saldo novo e observação;
   - desativação e reativação.
3. **Given** um histórico com mais de 25 ocorrências, **When** é aberto, **Then** mostra as 25 mais recentes e permite ver as anteriores.
4. **Given** um usuário que registrou movimentações e depois foi desativado pelo administrador técnico, **When** o histórico é aberto, **Then** o nome dele continua aparecendo nas ocorrências, com a marcação "(inativo)".
5. **Given** qualquer ocorrência do histórico, **When** qualquer usuário do painel procura como alterá-la ou apagá-la, **Then** não existe essa opção, nem pela tela nem por acesso direto ao sistema.

---

### User Story 4 - Liderança consulta o estoque sem poder alterar (Priority: P2)

O pastor ou a Tesouraria precisa saber quantas cadeiras a igreja tem ou se ainda há copo para o evento, sem risco de mexer no estoque. O administrador técnico concede a essa pessoa só a permissão de consultar o estoque.

**Why this priority**: separa quem consulta de quem movimenta e protege o saldo, mas a área funciona sem ela (Histórias 1 a 3).

**Independent Test**: provisionar um usuário só com a permissão de consultar o estoque. Conferir que ele vê a lista, os itens e os históricos, que não vê nenhum botão de cadastro, edição, desativação ou movimentação, e que o sistema recusa essas operações mesmo quando chamadas diretamente, sem passar pela tela.

**Acceptance Scenarios**:

1. **Given** um usuário só com a permissão de consultar o estoque, **When** abre o almoxarifado, **Then** vê a lista, os filtros, os itens e os históricos, sem os botões "Novo item", "Editar", "Desativar", "Entrada", "Saída" e "Ajuste".
2. **Given** esse mesmo usuário, **When** tenta cadastrar, editar ou movimentar por acesso direto ao sistema, sem passar pela tela, **Then** a operação é recusada com "Você não tem permissão para esta ação." e nada muda.
3. **Given** o diretório de usuários, **When** quem tem acesso a ele vê um usuário do papel novo, **Then** o papel aparece como "Almoxarifado" e as áreas como "Almoxarifado" (com edição) ou "Almoxarifado (só consulta)".

---

### User Story 5 - Itens abaixo do mínimo aparecem em destaque (Priority: P2)

Para não faltar papel higiênico, copo ou detergente no domingo, o responsável define um estoque mínimo nos itens de consumo. O sistema destaca o que chegou no mínimo ou abaixo dele, e o início do painel mostra quantos itens precisam de reposição.

**Why this priority**: transforma o cadastro em ajuda real para a compra, mas depende das Histórias 1 e 2.

**Independent Test**: definir estoque mínimo em alguns itens e registrar saídas até chegar ao mínimo. Conferir o destaque na lista, o filtro "Abaixo do mínimo" e a contagem no início do painel.

**Acceptance Scenarios**:

1. **Given** o item "Detergente" com mínimo 5 e saldo 6, **When** o responsável registra uma saída de 1, **Then** o item passa a aparecer com o selo "Repor" na lista (saldo igual ao mínimo).
2. **Given** itens com saldo menor ou igual ao mínimo, **When** o responsável marca o filtro "Abaixo do mínimo", **Then** vê só esses itens, com o saldo e o mínimo de cada um.
3. **Given** 4 itens ativos no mínimo ou abaixo dele, **When** um usuário com acesso ao estoque abre o início do painel, **Then** vê "4 itens precisam de reposição", com link para a lista já filtrada.
4. **Given** um item sem estoque mínimo definido ou inativo, **When** a lista é aberta, **Then** ele nunca recebe o selo "Repor" nem entra na contagem.

---

### User Story 6 - Equipe confere o estoque inteiro e acompanha as movimentações do período (Priority: P3)

Uma vez por ano (ou quando a liderança pedir), a equipe faz o inventário: baixa a lista de itens para conferir na prateleira e depois registra os ajustes. No dia a dia, o responsável quer ver tudo o que entrou e saiu num período, por item, por tipo ou por quem registrou.

**Why this priority**: facilita a prestação de contas e o inventário anual, mas a consulta item a item (História 3) já cobre o controle básico.

**Independent Test**: com itens e movimentações de vários usuários, abrir a lista geral de movimentações, filtrar por período, tipo, item e autor, e exportar a lista de itens. Abrir o arquivo numa planilha em pt-BR e conferir as colunas e os acentos.

**Acceptance Scenarios**:

1. **Given** movimentações de vários itens, **When** o responsável abre "Movimentações", **Then** vê todas as entradas, saídas e ajustes do mais recente para o mais antigo, com data/hora, item, tipo, quantidade, saldo novo, observação e quem registrou, 25 por página.
2. **Given** a lista de movimentações, **When** o responsável filtra por período, tipo, item ou quem registrou, **Then** vê só as correspondentes.
3. **Given** a lista de itens com filtros aplicados, **When** o responsável escolhe "Exportar lista", **Then** baixa um arquivo de planilha com os itens filtrados: nome, categoria, tipo, unidade, quantidade, estoque mínimo, local, estado de conservação, situação e data da última movimentação, que abre corretamente no Excel em pt-BR.
4. **Given** um usuário só com a permissão de consultar, **When** abre "Movimentações" ou exporta a lista, **Then** consegue as duas coisas (as duas são consultas).

---

### User Story 7 - Equipe faz o fechamento do consumo de um mês, de vários meses ou do ano (Priority: P3)

No fim do mês ou do ano, a equipe quer saber quanto foi usado de cada produto: escolhe o ano e os meses e recebe o relatório, para conferir na tela, imprimir ou abrir numa planilha. "Gasto" aqui é a **quantidade usada**; o sistema não registra preços.

**Why this priority**: acrescentada depois da entrega das histórias 1 a 6, a pedido de quem usa; aproveita as saídas que a História 2 já registra.

**Independent Test**: com saídas em meses diferentes, abrir o relatório, escolher um mês, vários meses e o ano inteiro, conferir as somas por item e baixar o PDF e a planilha.

**Acceptance Scenarios**:

1. **Given** saídas registradas, **When** o responsável abre "Relatório de consumo", **Then** vê, do ano atual (de janeiro até o mês de hoje), cada item que teve saída, com categoria, unidade, a quantidade usada em cada mês e o total.
2. **Given** o relatório, **When** o responsável marca um ou mais meses (seguidos ou não) e o ano, **Then** vê só o consumo desses meses; com um mês só, aparece apenas o total.
3. **Given** o relatório, **When** o responsável filtra por categoria ou tipo, **Then** vê só os itens correspondentes.
4. **Given** um item com entradas, saídas e ajustes no período, **When** aparece no relatório, **Then** o total é a soma **só das saídas** (BR-101).
5. **Given** o relatório com itens, **When** o responsável escolhe "Baixar PDF" ou "Exportar planilha", **Then** baixa o arquivo do mesmo período e filtros; o PDF traz o período, a data de geração e os itens por categoria, e a planilha abre no Excel em pt-BR.
6. **Given** um usuário só com a permissão de consultar, **When** abre o relatório e baixa os arquivos, **Then** consegue; sem permissão do estoque, não vê a área.

---

### Edge Cases

- **Nome repetido com grafia diferente**: "Copo Plástico", "copo plastico" e "COPO PLÁSTICO" são o mesmo nome; o segundo cadastro é recusado (FR-005). Item inativo também conta, para não criar duplicata de algo desativado: o sistema sugere reativar.
- **Saldo zero**: permitido. O item continua ativo e aparece com quantidade 0 (e com "Repor", se tiver mínimo).
- **Saída que zera o item de patrimônio** (ex.: o único sofá foi descartado): é uma saída comum, com observação; depois o responsável pode desativar o item.
- **Mudança de unidade** (ex.: de "Caixa" para "Unidade"): permitida, mas a quantidade **não** é convertida; o formulário avisa "A quantidade não é convertida. Se precisar, registre um ajuste de contagem." e o histórico registra a troca.
- **Mudança de tipo** (consumo ↔ patrimônio): permitida e registrada no histórico. O estado de conservação só é mostrado para patrimônio; se o tipo vira consumo, o estado deixa de aparecer, mas o histórico guarda o valor anterior.
- **Duas pessoas editando os dados do mesmo item ao mesmo tempo**: a segunda gravação é recusada com "Este item foi alterado por outra pessoa enquanto você editava. Recarregue para ver a versão atual." e nada é sobrescrito.
- **Movimentação em item desativado enquanto o formulário estava aberto**: recusada (FR-016).
- **Quantidade muito grande** (erro de digitação, ex.: 5000000): recusada acima do limite de 999.999 por movimentação e de saldo.
- **Usuário perde a permissão no meio do uso**: a próxima ação é recusada (regra geral do painel).
- **Observação com dados pessoais**: a observação é texto livre da equipe; a tela orienta "Não registre dados pessoais (telefone, endereço, documento)". O nome de quem registrou vem do usuário logado, não da observação.
- **Item sem movimentação há muito tempo**: continua normal; a lista exportada mostra a data da última movimentação para ajudar na conferência.
- **Sessão expira com o formulário preenchido**: o texto digitado não é guardado no navegador (regra do painel para formulários que não são de conteúdo); o usuário entra de novo e refaz a operação.

## Requirements *(mandatory)*

### Functional Requirements

**Acesso e papel novo (Histórias 1 e 4)**

- **FR-001**: O sistema MUST ter duas permissões novas: **consultar o estoque** (ver a lista, os itens, os históricos, as movimentações e exportar) e **gerenciar o estoque** (tudo da consulta, mais cadastrar, editar, desativar, reativar e movimentar).
- **FR-002**: O sistema MUST ter um papel de referência novo, **Almoxarifado**, com as duas permissões. Os papéis existentes não mudam; o administrador técnico pode conceder só a consulta a qualquer usuário, como as demais permissões (fora da aplicação).
- **FR-003**: O sistema MUST mostrar o item "Almoxarifado" no menu do painel e o atalho no início do painel só para quem tem uma das duas permissões, e MUST revalidar a permissão em toda operação, inclusive quando chamada diretamente, sem passar pela tela. Sem a permissão, a tela mostra "Você não tem acesso a esta área" e a operação é recusada.
- **FR-004**: O diretório de usuários MUST exibir o papel como "Almoxarifado" e as áreas como "Almoxarifado" ou "Almoxarifado (só consulta)".

**Cadastro de itens (História 1)**

- **FR-005**: Quem gerencia o estoque MUST poder cadastrar um item com:
  - **nome** (obrigatório, 2 a 120 caracteres, único sem diferenciar maiúsculas, minúsculas e acentos, entre ativos e inativos: "Já existe um item com este nome."; se o item existente estiver inativo: "Já existe um item inativo com este nome. Reative-o em vez de cadastrar outro.");
  - **categoria** (obrigatória, de uma lista fixa: Escritório e papelaria; Descartáveis; Copa e cozinha; Limpeza e higiene; Mobiliário; Som, vídeo e eletrônicos; Decoração e eventos; Ferramentas e manutenção; Outros);
  - **tipo** (obrigatório: Material de consumo ou Patrimônio);
  - **unidade** (obrigatória, de uma lista fixa: Unidade, Pacote, Caixa, Resma, Rolo, Frasco, Galão, Fardo, Par, Jogo, Kit);
  - **local de armazenamento** (opcional, até 120 caracteres, texto livre, ex.: "Almoxarifado — prateleira 2", "Cantina", "Templo");
  - **estoque mínimo** (opcional, inteiro de 0 a 999.999);
  - **estado de conservação** (opcional, só para Patrimônio: Novo, Bom, Regular, Ruim);
  - **observações** (opcional, até 1.000 caracteres);
  - **quantidade inicial** (obrigatória na criação, inteiro de 0 a 999.999).
- **FR-006**: Ao cadastrar um item com quantidade inicial maior que zero, o sistema MUST registrar automaticamente uma entrada "Saldo inicial" com essa quantidade, de modo que o saldo seja sempre explicado pelas movimentações.
- **FR-007**: Quem gerencia o estoque MUST poder editar todos os dados do item, **exceto a quantidade**, que só muda por movimentação (FR-011 a FR-016).
- **FR-008**: O sistema MUST recusar a gravação de dados de um item que outra pessoa alterou depois que o formulário foi aberto, com "Este item foi alterado por outra pessoa enquanto você editava. Recarregue para ver a versão atual.".
- **FR-009**: Quem gerencia o estoque MUST poder desativar um item **só com saldo zero** ("Zere o saldo com uma saída ou um ajuste antes de desativar o item.") e reativar um item inativo. Item com movimentação nunca é excluído (FR-028).
- **FR-028**: Quem gerencia o estoque MUST poder excluir, com confirmação, um item sem entrada, saída ou ajuste (o saldo inicial não conta), ativo ou inativo. A exclusão apaga o item e o histórico dele, é definitiva e entra na auditoria (BR-102, ADR-030).
- **FR-010**: A lista do almoxarifado MUST:
  - mostrar nome, categoria, tipo, quantidade com a unidade, local, situação e o selo "Repor" (FR-021);
  - ter busca por nome (sem diferenciar maiúsculas, minúsculas e acentos) e filtros por categoria, tipo, local, situação (padrão: só ativos) e "Abaixo do mínimo";
  - ordenar por nome, paginar 25 itens por página e manter os filtros no endereço da página (para voltar e compartilhar o link);
  - virar cartões em telas estreitas, para uso no celular dentro do almoxarifado.

**Movimentações (História 2)**

- **FR-011**: Quem gerencia o estoque MUST poder registrar, num item ativo:
  - **Entrada**: soma a quantidade ao saldo;
  - **Saída**: subtrai a quantidade do saldo;
  - **Ajuste de contagem**: o usuário informa a quantidade contada, e o sistema registra a diferença (positiva ou negativa) em relação ao saldo atual.
- **FR-012**: Entrada e saída MUST aceitar só quantidade inteira de 1 a 999.999 ("Informe uma quantidade inteira maior que zero."). O ajuste MUST aceitar quantidade contada inteira de 0 a 999.999, diferente do saldo atual ("A quantidade contada é igual ao saldo atual. Não há o que ajustar.").
- **FR-013**: Toda movimentação MUST aceitar uma observação de até 500 caracteres, **obrigatória no ajuste** ("Explique o motivo do ajuste."). A tela MUST orientar a não registrar dados pessoais na observação.
- **FR-014**: O sistema MUST recusar a saída maior que o saldo ("Saldo insuficiente: há N em estoque.") e uma entrada que leve o saldo acima de 999.999. O saldo MUST nunca ficar negativo, **inclusive com movimentações simultâneas** do mesmo item.
- **FR-015**: Toda movimentação MUST gravar: item, tipo, quantidade movimentada (com sinal), saldo anterior, saldo novo, observação, quem registrou e data/hora. Movimentações MUST NOT ser editadas nem excluídas; a correção de um erro é uma nova movimentação.
- **FR-016**: O sistema MUST recusar movimentação em item inativo ("Este item está inativo. Reative-o para movimentar.").
- **FR-017**: Para todo item, o saldo atual MUST ser igual à soma das quantidades de todas as suas movimentações.

**Histórico e autoria (História 3)**

- **FR-018**: O sistema MUST registrar no histórico do item, com autor e data/hora: o cadastro (dados iniciais), cada alteração de dados (só os campos alterados, com valor anterior e novo), cada movimentação, a desativação e a reativação.
- **FR-019**: A tela do item MUST mostrar "Cadastrado por {nome} em {data, hora}", "Última alteração por {nome} em {data, hora}" e o histórico completo, do mais recente para o mais antigo, 25 ocorrências por vez. Autor desativado aparece com "(inativo)".
- **FR-020**: O histórico MUST ser só de inclusão: nenhuma tela ou operação do sistema altera ou apaga uma ocorrência, salvo a exclusão de um item sem movimentação (FR-028). O histórico do estoque não expira com o tempo (não contém dados pessoais do público).

**Estoque mínimo (História 5)**

- **FR-021**: Um item ativo com estoque mínimo definido e saldo **menor ou igual** ao mínimo MUST aparecer com o selo "Repor" na lista e no detalhe, e entrar no filtro "Abaixo do mínimo".
- **FR-022**: O início do painel MUST mostrar, para quem tem acesso ao estoque, "N itens precisam de reposição" com link para a lista filtrada, ou nada quando N for zero.

**Movimentações do período e exportação (História 6)**

- **FR-023**: O sistema MUST ter uma lista geral de movimentações de todos os itens, do mais recente para o mais antigo, com filtros por período, tipo, item e quem registrou, 25 por página.
- **FR-024**: Quem tem acesso ao estoque MUST poder exportar a lista de itens, com os filtros aplicados, num arquivo de planilha que abre corretamente no Excel em pt-BR (acentos e separador), com as colunas da História 6, cenário 3.

**Relatório de consumo (História 7)**

- **FR-026**: Quem tem acesso ao estoque MUST poder ver quanto foi usado de cada item num ano, escolhendo meses (um, vários ou nenhum, que vale o ano inteiro; no ano atual, até o mês de hoje), com filtros por categoria e tipo. O consumo é a soma das saídas registradas, por mês no horário de Brasília (BR-101): entradas, saldo inicial e ajustes de contagem não contam. Aparecem os itens com saída no período, inclusive os hoje inativos.
- **FR-027**: O relatório MUST poder ser baixado em PDF e em planilha, com o mesmo período e filtros.

**Registro de auditoria**

- **FR-025**: Cadastro, alteração, desativação e reativação de itens e a exportação MUST entrar também no registro de auditoria geral do sistema (quem, o quê, quando, de onde), sem dados pessoais.

### Key Entities *(include if feature involves data)*

- **Item do almoxarifado**: algo que a igreja guarda e conta. Nome único, categoria, tipo (consumo ou patrimônio), unidade, local, estoque mínimo, estado de conservação (patrimônio), observações, saldo atual, situação (ativo/inativo), quem cadastrou e quando, quem alterou por último e quando. Só é excluído enquanto não tem entrada, saída nem ajuste.
- **Movimentação**: entrada, saída ou ajuste de contagem de um item. Quantidade com sinal, saldo anterior, saldo novo, observação, quem registrou e quando. Imutável. A soma das movimentações de um item é o saldo dele.
- **Ocorrência do histórico do item**: o registro imutável de um cadastro, de uma alteração de dados (campos com valor anterior e novo), de uma desativação ou de uma reativação, com autor e data/hora. Junto com as movimentações, forma o histórico do item.
- **Papel Almoxarifado e permissões do estoque**: o papel de referência novo e as duas permissões (consultar, gerenciar), concedidas fora da aplicação como as demais.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Um voluntário que nunca usou a área cadastra um item novo com quantidade inicial em até 2 minutos, sem ajuda, no teste de usabilidade.
- **SC-002**: Pelo celular, dentro do almoxarifado, o responsável encontra um item e registra uma saída em até 30 segundos.
- **SC-003**: Em teste com 3 voluntários, todos descobrem em até 1 minuto quem registrou a última saída de um item e quando.
- **SC-004**: 100% das movimentações e alterações de itens têm autor e data/hora no histórico; zero ocorrências alteradas ou apagadas (fora a exclusão de item sem movimentação, FR-028).
- **SC-005**: Para 100% dos itens, o saldo é igual à soma das movimentações, e nenhum saldo fica negativo, inclusive num teste com 10 saídas simultâneas do mesmo item.
- **SC-006**: Com 2.000 itens e 50.000 movimentações cadastrados, a busca e os filtros da lista respondem em até 1 segundo.
- **SC-007**: No primeiro inventário anual depois da entrega, a equipe confere o estoque pela lista exportada e registra os ajustes no próprio painel, sem planilha paralela.
- **SC-008**: Nos testes por papel, 100% das tentativas de consultar o estoque sem permissão, e de alterá-lo só com a permissão de consulta, são recusadas.
- **SC-009**: A área do almoxarifado não tem violação de acessibilidade grave ou crítica e não aumenta o custo mensal de infraestrutura.
- **SC-010**: O fechamento de um mês sai em até 1 minuto (escolher o período e baixar o arquivo), sem somar nada à mão.

## Assumptions

- **Escala**: até cerca de 2.000 itens, algumas dezenas de movimentações por semana e de 1 a 3 pessoas registrando. Um único almoxarifado; o local é texto livre por item.
- **Quantidades inteiras**: o sistema conta embalagens e peças (resmas, frascos, galões, unidades), não frações. Produto de limpeza é contado por frasco ou galão, não por litro.
- **Categorias e unidades**: listas fixas e curtas, com "Outros" na categoria. Mudar as listas é uma alteração do sistema, não do painel.
- **Patrimônio por quantidade**: cadeiras, sofás e vasilhas iguais formam um item com quantidade. Não há controle individual por peça (plaqueta, número de série).
- **Sem valores**: o sistema não registra preço, custo nem valor do patrimônio.
- **Correção por nova movimentação**: lançamento errado não é editado nem excluído; corrige-se com uma movimentação nova, de modo que o histórico mostre o erro e a correção.
- **Quem retirou**: a movimentação registra quem lançou no painel. Para quem o material foi entregue entra, se necessário, na observação, sem dados pessoais.
- **Provisionamento**: o papel novo é atribuído pelo administrador técnico, fora da aplicação, como os demais papéis. Quem já tem usuário só passa a ter acesso ao estoque quando o administrador técnico conceder.
- **Histórico permanente**: o histórico do estoque identifica só os usuários do painel (a equipe), como o histórico de atendimento dos contatos, e não expira.
- **Sem avisos por e-mail**: o alerta de reposição aparece só no painel.
- **Sem rascunho**: os formulários do almoxarifado não guardam texto no navegador.
- **Visual**: o canvas de design ainda não tem tela do almoxarifado; a área segue os padrões das telas de lista, detalhe e histórico que o painel já tem.

## Dependencies

| Dependência | Responsável | Bloqueia |
|---|---|---|
| Painel da spec 001 no ar (login, menu por permissão, diretório de usuários, início do painel) | Já entregue | — |
| Registro da decisão de arquitetura (módulo novo, permissões e papel novos) antes do código | Responsável pelo projeto | Início da implementação |
| Indicação de quem terá o papel Almoxarifado e de quem só consulta | Liderança | Uso em produção |
| Lista inicial de itens (opcional): se houver planilha, o cadastro inicial é feito pelo painel, item a item | Responsável pelo almoxarifado | Nada (o sistema começa vazio) |

## Out of Scope

- Empréstimo de bens com prazo de devolução (ex.: cadeiras emprestadas a membros), reservas e agendamento de uso de salas ou equipamentos.
- Pedidos ou requisições de material pelos ministérios, com aprovação.
- Compras, fornecedores, notas fiscais, preços, custos, depreciação e valor do patrimônio.
- Controle individual por peça (plaqueta, número de série), fotos dos itens e código de barras ou QR Code.
- Vários almoxarifados com transferência entre eles.
- Categorias e unidades editáveis pelo painel.
- Importação de planilha e edição em lote.
- Alertas de reposição por e-mail ou WhatsApp.
- Acesso do público ou de membros sem login ao estoque.
