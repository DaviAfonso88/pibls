# Almoxarifado: manual de quem cuida do estoque

O almoxarifado do painel guarda os materiais e o patrimônio da igreja: papel, caneta, copo, vasilha, produto de limpeza, cadeira, sofá. Para cada item ele mostra **quanto existe**, **onde está** e **quem mexeu**.

## Quem pode fazer o quê

| Quem | O que faz |
|---|---|
| Quem cuida do almoxarifado | Cadastra, edita, desativa, reativa e registra entradas, saídas e ajustes |
| Quem só consulta | Vê os itens, o histórico e as movimentações, e exporta a lista. Não vê os botões que alteram |

O acesso é dado pelo administrador técnico. Depois de entrar no painel, abra **Almoxarifado** no menu. Se o item não aparece, peça o acesso a ele.

## A lista de itens

- **Buscar pelo nome**: não precisa de acento nem de maiúscula.
- **Filtros**: categoria, tipo, local, situação (ativos, inativos ou todos) e **Só abaixo do mínimo**.
- **Limpar filtros** volta à lista completa.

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

## Quem fez o quê

- Cada item mostra quem cadastrou e quem fez a última alteração.
- O **Histórico**, no item, lista tudo o que aconteceu, do mais novo para o mais antigo.
- **Movimentações** (botão na lista) reúne as entradas, saídas e ajustes de todos os itens. Filtre por período, tipo, item ou quem registrou. No filtro de item, digite e **escolha o nome da lista de sugestões**.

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
