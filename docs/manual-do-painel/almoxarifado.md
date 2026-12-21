# Almoxarifado: manual de quem cuida do estoque

O almoxarifado do painel guarda os materiais e o patrimônio da igreja: papel, caneta, copo, vasilha, produto de limpeza, cadeira, sofá. Para cada item ele mostra **quanto existe**, **onde está** e **quem mexeu**.

## Quem pode fazer o quê

| Quem | O que faz |
|---|---|
| Quem cuida do almoxarifado | Cadastra, edita, desativa, reativa, exclui cadastro errado e registra entradas, saídas e ajustes |
| Quem só consulta | Vê os itens, o histórico e as movimentações, e exporta a lista. Não vê os botões que alteram |

O acesso é dado pelo administrador técnico. Depois de entrar no painel, abra **Almoxarifado** no menu. Se o item não aparece, peça o acesso a ele.

## Como a tela é organizada

No topo há três abas: **Itens** (a lista), **Movimentações** (tudo o que entrou e saiu) e **Relatório de consumo** (o fechamento do mês ou do ano).

## A lista de itens

Acima da lista, três números resumem o estoque. Clique em um deles para ver o que ele conta:

- **Itens ativos**: quantos itens estão em uso;
- **Para repor**: quantos chegaram ao estoque mínimo;
- **Movimentações no mês**: quantas entradas, saídas e ajustes houve desde o dia 1º.

Para achar um item:

- **Buscar pelo nome**: não precisa de acento nem de maiúscula.
- **Filtros**: categoria, tipo, local, situação (ativos, inativos ou todos) e **Só abaixo do mínimo**.
- **Limpar filtros** volta à lista completa.
- No celular, os filtros ficam atrás do botão **Filtros**.

Clique no nome para abrir o item, com o saldo, os dados e o histórico.

## Cadastrar um item

Antes de cadastrar, **busque pelo nome**: o sistema não aceita dois itens com o mesmo nome. Se o nome for de um item inativo, reative-o em vez de criar outro.

1. Clique em **Novo item**.
2. Preencha:

| Campo | Como preencher |
|---|---|
| Nome | O que é, com a medida quando ajudar: "Copo plástico 200 ml" |
| Categoria | A que mais combina; na dúvida, "Outros" |
| Tipo | **Material de consumo** (acaba com o uso: papel, detergente) ou **Patrimônio** (fica: cadeira, sofá, caixa de som) |
| Unidade | Como se conta: unidade, pacote, caixa, resma, frasco… |
| Quantidade inicial | Quanto existe hoje |
| Estoque mínimo | Opcional. Quando o saldo chegar a este número, o item aparece como **Repor** |
| Local | Onde está: "Armário da secretaria", "Despensa da cozinha" |
| Estado de conservação | Só para patrimônio: novo, bom, regular ou ruim |
| Observações | Opcional |

3. Clique em **Salvar**.

Depois do cadastro, a quantidade **só muda por entrada, saída ou ajuste**. Os outros dados mudam em **Editar**.

## Entrada, saída e ajuste

Abra o item e escolha o botão.

| Quando | Botão | O que informar |
|---|---|---|
| Chegou material (compra, doação) | **Entrada** | A quantidade que chegou |
| Material foi usado, entregue ou descartado | **Saída** | A quantidade que saiu |
| A contagem não bate com o sistema | **Ajuste de contagem** | A **quantidade contada** (o total que existe) e o motivo |

- A **observação** ajuda quem consulta depois: "Culto de domingo", "Ministério Infantil", "Compra na papelaria". No ajuste ela é **obrigatória**.
- A saída não pode ser maior que o saldo.
- Antes de clicar em **Registrar**, confira o número: o lançamento não pode ser apagado.

## Lancei errado. Como corrijo?

Nada é apagado nem editado no histórico. **Registre uma nova movimentação** que conserte o saldo:

- Lançou uma saída de 10 e era de 1: faça uma **entrada** de 9, com a observação "Correção da saída lançada errada".
- Não sabe quanto errou: conte o que existe e faça um **ajuste de contagem**, explicando o motivo.

Erro no nome, no local ou em outro dado: use **Editar**. O histórico guarda o valor anterior.

Se aparecer "Este item foi alterado por outra pessoa enquanto você editava", clique em **Recarregar**, confira o que mudou e faça a sua alteração de novo.

## Repor

O item com estoque mínimo recebe o selo **Repor** quando o saldo é igual ou menor que o mínimo. O início do painel mostra quantos itens precisam de reposição; use **Ver no almoxarifado** para chegar à lista deles.

## Desativar e reativar

Use **Desativar** quando o item não existe mais na igreja (um sofá descartado, um produto que não se compra mais).

1. Zere o saldo com uma saída (explicando o destino) ou um ajuste.
2. Clique em **Desativar** e confirme.

O item sai da lista, mas o histórico continua guardado. Para vê-lo, filtre a situação por **Inativos**. **Reativar** o traz de volta.

## Excluir um item cadastrado por engano

Use **Excluir** só para o que não devia ter sido cadastrado (nome errado, item repetido, teste).

1. Abra o item e clique em **Excluir**.
2. Confirme. O item e o histórico dele são apagados, e **não dá para desfazer**.

Só é possível enquanto o item não tem entrada, saída nem ajuste (a quantidade inicial do cadastro não conta). Se ele já foi movimentado, **desative-o**.

## Quem fez o quê

- Cada item mostra quem cadastrou e quem fez a última alteração.
- O **Histórico**, no item, é uma tabela com tudo o que aconteceu, do mais novo para o mais antigo: a data, o que houve, a quantidade, o saldo antes e depois (30 → 25), os detalhes e quem fez. Os registros mais antigos ficam nas páginas seguintes, pelos números embaixo da tabela.
- **Movimentações** (aba no topo) reúne as entradas, saídas e ajustes de todos os itens. Filtre por período, tipo, item ou quem registrou. No filtro de item, digite e **escolha o nome da lista que aparece**.

## Fechamento: quanto foi usado no mês ou no ano

No almoxarifado, abra a aba **Relatório de consumo**.

1. Escolha o **Ano**.
2. Marque o **mês** ou os **meses** que quer fechar (podem ser salteados). Sem marcar nenhum, o relatório cobre o ano inteiro; no ano atual, até o mês de hoje.
3. Se quiser, filtre por **Categoria** ou **Tipo**.
4. Confira na tela: cada linha é um item, com o que foi usado em cada mês e o **Total usado**, na unidade do item.
5. Use **Baixar PDF** para imprimir ou enviar, ou **Exportar planilha** para abrir no Excel.

O relatório soma só as **saídas**. Entradas e **ajustes de contagem** não entram: se alguém usou um material e não registrou a saída, o ajuste corrige o saldo, mas o uso não aparece no fechamento. Registre a saída na hora.

Uma saída lançada por engano e corrigida com uma entrada **continua somando** no consumo. Anote a correção na observação e desconte ao conferir o relatório.

Não há total geral, porque os itens são contados em unidades diferentes. O sistema não registra preços.

## Inventário anual do patrimônio

1. Na lista, filtre o **Tipo** por **Patrimônio** (para conferir também o material de consumo, deixe em **Todos**) e a **Situação** por **Ativos**.
2. Clique em **Exportar lista**. O arquivo `almoxarifado-AAAAMMDD.csv` abre no Excel e já vem com os filtros escolhidos, na ordem em que os itens foram cadastrados. No Excel, ordene por **Local** para facilitar a ronda.
3. Imprima e confira item por item, anotando a quantidade contada e o estado de conservação.
4. No painel:
   - quantidade diferente: **Ajuste de contagem**, com a observação "Inventário" e o ano;
   - estado de conservação ou local diferente: **Editar**.
5. Exporte a lista de novo e guarde o arquivo com os documentos da igreja. Ele é o retrato do patrimônio naquela data.

## O que não escrever na observação

A observação é vista por todos que têm acesso ao almoxarifado e **não pode ser apagada**. Não registre:

- telefone, endereço, e-mail ou documento de ninguém;
- nome de criança;
- informação de saúde, de dinheiro ou assunto pessoal de alguém;
- senha ou código de acesso.

Prefira o ministério ou a ocasião: "Emprestado ao Ministério de Jovens". O nome de quem registrou já fica guardado automaticamente.

## Se algo der errado

- A sessão expirou com o formulário preenchido: entre de novo e preencha outra vez (o texto não fica guardado no navegador).
- Uma ação foi recusada: leia a mensagem na tela; ela diz o motivo.
- Não consegue entrar ou perdeu o acesso: fale com o administrador técnico.
