# Contrato de telas do painel: Almoxarifado

**Feature**: `002-controle-estoque-almoxarifado` | **Date**: 2026-11-30

> Telas internas da rota única do painel (`routes/admin/app.tsx`, ADR-019), cada uma num chunk lazy. Não há board no canvas para esta área (research R-09): o layout segue `AdminMinisterios` (lista + formulário), `AdminContato` (detalhe + histórico) e os componentes de `~/shared/ui`. Tokens semânticos do tema, sem hex solto. Mobile a partir de 360 px: menu em gaveta abaixo de `lg`, tabelas viram cartões abaixo de `md`.

## Rotas e guards

| Path | Tela | Guard (`RequirePermission`) | Botões de escrita |
|---|---|---|---|
| `/admin/almoxarifado` | Lista de itens | `estoque.read` ou `estoque.write` | "Novo item", "Exportar lista" (este também para quem só consulta) |
| `/admin/almoxarifado/novo` | Formulário de item novo | `estoque.write` | — |
| `/admin/almoxarifado/:id` | Detalhe do item + histórico | `estoque.read` ou `estoque.write` | "Entrada", "Saída", "Ajuste de contagem", "Editar", "Desativar"/"Reativar", "Excluir" só com `estoque.write` |
| `/admin/almoxarifado/:id/editar` | Formulário de edição | `estoque.write` | — |
| `/admin/almoxarifado/movimentacoes` | Movimentações de todos os itens | `estoque.read` ou `estoque.write` | — |
| `/admin/almoxarifado/relatorio` | Relatório de consumo | `estoque.read` ou `estoque.write` | "Baixar PDF" e "Exportar planilha" (também para quem só consulta) |

- **Menu** (`AdminNav`): grupo "Igreja", item "Almoxarifado", ícone `PackageIcon`, `permission: SEE_INVENTORY` (`["estoque.read", "estoque.write"]`).
- **Início do painel**: atalho "Almoxarifado" (mesma permissão) e, quando `below_minimum_count > 0`, o cartão "N itens precisam de reposição" com link para `/admin/almoxarifado?abaixo_do_minimo=1`. Com 1: "1 item precisa de reposição".
- Os guards são só experiência; a API decide (BR-076).

## Moldura comum (revisão de 2026-12-11)

- **Topo** das três telas (lista, movimentações, relatório): título, subtítulo, as ações da tela à direita e as **abas** "Itens" · "Movimentações" · "Relatório de consumo" (links, `nav` "Seções do almoxarifado", `aria-current="page"` na aberta). O item e o formulário não têm abas: têm "Voltar para a lista" / "Voltar para o item".
- **Filtros** numa faixa acima da tabela, com rótulo visível. Abaixo de `md` os campos recolhem atrás do botão "Filtros" (com "N em uso"); na lista, a busca e "Só abaixo do mínimo" ficam sempre à vista. "Limpar filtros" aparece só com filtro em uso, na própria faixa.
- **Tabelas** (`DataTable` + `table-style.ts`): cabeçalho com fundo claro, números à direita, nome do item como link. Com menos de 56rem de largura útil, a tabela junta colunas (`hideWhenNarrow`) em vez de rolar para o lado; abaixo de `md`, vira uma lista de linhas compactas (`renderCompact`).
- **Tipo da ocorrência** em selo com ícone: verde para o que entra, azul para o que sai, neutro para o resto. O nome sempre está escrito.

## 1. Lista (`/admin/almoxarifado`)

- **Título** "Almoxarifado"; subtítulo "Materiais e patrimônio da igreja". Ação "Novo item".
- **Resumo do estoque**: três números, cada um um link. "Itens ativos" (lista sem filtro), "Para repor" (`below_minimum_count`, com cor de aviso quando maior que zero; lista filtrada) e "Movimentações no mês" (movimentações desde o dia 1º). Não mudam com os filtros; uma falha vira "—" e não derruba a lista. Usam as rotas que já existem, com `per_page=1` para ler só `meta.total`.
- **Filtros** (no endereço, para voltar e compartilhar): busca `q` ("Buscar pelo nome"), Categoria, Tipo, Local (opções de `meta.locations`), Situação (Ativos · Inativos · Todos; padrão Ativos), caixa "Só abaixo do mínimo". Parâmetros na URL em pt-BR: `busca`, `categoria`, `tipo`, `local`, `situacao`, `abaixo_do_minimo`, `pagina`.
- **Colunas** (`md`+): Item (link para o detalhe) · Categoria · Local · Em estoque ("30 pacotes"; singular/plural pelo rótulo da unidade) · Mínimo · Situação. A situação é uma só: "Inativo", "Repor" (variante de aviso, BR-099) ou "Ativo".
- **Linhas compactas** (< `md`): nome e situação; categoria, local e quantidade; a linha inteira é o link.
- **Estados**: carregando (skeleton), vazio sem filtro ("Nenhum item cadastrado ainda." + "Cadastrar o primeiro item" para quem gerencia), vazio com filtro ("Nenhum item encontrado com esses filtros." + "Limpar filtros"), erro (`ErrorState` com "Tentar de novo").
- **Paginação**: 25 por página.
- **Exportar lista**: baixa `almoxarifado-AAAAMMDD.csv` com os filtros atuais.

## 2. Formulário de item (`/novo` e `/:id/editar`)

Três grupos, na ordem dos campos: "O que é" (nome, categoria, tipo), "Quanto existe" (unidade, quantidade inicial, estoque mínimo) e "Mais detalhes" (local, estado de conservação, observações).

| Campo | Controle | Ajuda / validação no cliente (Zod espelha o Form Request) |
|---|---|---|
| Nome | `Input` | 2 a 120 caracteres |
| Categoria | `NativeSelect` | Lista fixa (data-model) |
| Tipo | `RadioGroup` | "Material de consumo" · "Patrimônio" |
| Unidade | `NativeSelect` | Lista fixa |
| Quantidade inicial | `Input type=number inputmode=numeric` | **Só no cadastro**; 0 a 999.999; ajuda "Quanto existe hoje. Depois, a quantidade muda só por entrada, saída ou ajuste." |
| Estoque mínimo | `Input` numérico | Opcional; ajuda "Quando o saldo chegar a este número, o item aparece como 'Repor'." |
| Local | `Input` com `datalist` de `meta.locations` | Opcional; até 120 |
| Estado de conservação | `NativeSelect` | Só aparece com Tipo = Patrimônio |
| Observações | `Textarea` | Opcional; até 1.000 |

- Na edição, a **quantidade não aparece** como campo (FR-007); o formulário mostra "Quantidade atual: 30 pacotes" como texto, e envia `version`.
- Ao trocar a unidade de um item que já tem saldo: aviso inline "A quantidade não é convertida. Se precisar, registre um ajuste de contagem.".
- **Erros 409**: `DUPLICATE_ITEM_NAME` no campo Nome; com `details[0].code = ITEM_INACTIVE`, link "Ver item inativo" para `/admin/almoxarifado?situacao=inativos&busca=<nome>`. `EDIT_CONFLICT`: alerta acima do botão com "Recarregar" (descarta o que foi digitado só depois da confirmação).
- Botões "Salvar" (primário) e "Cancelar". Sucesso: toast "Item cadastrado." / "Item atualizado." e volta ao detalhe.
- **Sem rascunho local** (`shared/drafts` proibido fora de content/events).

## 3. Detalhe do item (`/:id`)

- **Cabeçalho**: nome (h1), selo "Repor" ou "Inativo", e "Editar", "Desativar"/"Reativar" e "Excluir".
- **Cartão do saldo**: "Em estoque" com a **quantidade em destaque** ("25 pacotes") e, ao lado, os botões de movimentação; embaixo, a ficha (categoria, tipo, local, mínimo, estado de conservação do patrimônio e, se houver, observações) e a autoria.
- **Autoria**: "Cadastrado por {nome} em {dd/mm/aaaa, hh:mm}" e "Última alteração por {nome} em {…}"; autor desativado com "(inativo)".
- **Ações** (só `estoque.write`): "Entrada", "Saída", "Ajuste de contagem" (cada uma abre o diálogo de movimentação), "Editar", "Desativar" (confirmação; recusa 409 `ITEM_HAS_STOCK` mostrada no diálogo) ou "Reativar", e "Excluir" (confirmação destrutiva; recusa 409 `ITEM_HAS_MOVEMENTS` mostrada no diálogo; no sucesso, toast "Item excluído." e volta para a lista). Item inativo: botões de movimentação desabilitados com o texto "Reative o item para movimentar.".
- **Histórico** (todos com acesso): **tabela**, da ocorrência mais recente para a mais antiga, 25 por página, com os números de página embaixo (`?pagina=2`); trocar de página não empilha linhas nem muda a rolagem. Colunas: Data e hora · O que houve (selo) · Quantidade com sinal ("−5 pacotes") · Saldo ("30 → 25"; para leitor de tela, "de 30 para 25") · Detalhes · Quem fez. Detalhes traz a observação, "Cadastrou o item" ou, na alteração, um campo por linha ("Alterou Local: “Cantina” → “Almoxarifado”", com os rótulos pt-BR dos enums). Sem valor, "—".
- Item inexistente ou sem acesso: tela "Item não encontrado" com link para a lista.

## 4. Diálogo de movimentação

- `Dialog` com título "Registrar entrada", "Registrar saída" ou "Ajuste de contagem"; mostra "Saldo atual: 30 pacotes".
- Entrada/Saída: campo "Quantidade" (inteiro ≥ 1). Saída mostra "Saldo depois: 25" em tempo real e recusa no cliente acima do saldo (o servidor confere de novo).
- Ajuste: campo "Quantidade contada" (inteiro ≥ 0); mostra a diferença ("−3 em relação ao saldo"); observação **obrigatória**.
- Observação: `Textarea` até 500, com a orientação "Não registre dados pessoais (telefone, endereço, documento)." e exemplos no placeholder ("Ex.: Culto de domingo, Ministério Infantil, compra na papelaria").
- Erros 409 (`INSUFFICIENT_STOCK`, `NOTHING_TO_ADJUST`, `ITEM_INACTIVE`, `STOCK_LIMIT_EXCEEDED`): alerta dentro do diálogo com a mensagem da BR; `INSUFFICIENT_STOCK` recarrega o item para atualizar o saldo exibido.
- Sucesso: fecha, toast "Saída registrada. Saldo: 25 pacotes.", invalida item, histórico, lista e resumo.
- Foco vai para o campo de quantidade ao abrir e volta para o botão de origem ao fechar.

## 5. Movimentações (`/admin/almoxarifado/movimentacoes`)

- Filtros: período (de/até, `date-picker`), tipo, item (busca), quem registrou (`meta.actors`). Na URL: `de`, `ate`, `tipo`, `item`, `autor`, `pagina`.
- Colunas: Data e hora · Item (link) · Tipo (selo) · Quantidade (com sinal e unidade) · Saldo depois (só o número) · Observação · Quem registrou. Linhas compactas abaixo de `md`.
- Estados: carregando, vazio ("Nenhuma movimentação neste período."), erro.

## 6. Relatório de consumo (`/admin/almoxarifado/relatorio`)

- Chega-se pela aba "Relatório de consumo". Título "Relatório de consumo"; subtítulo "Quanto foi usado de cada item no período.".
- Filtros: Ano (`meta.years`), Categoria, Tipo e o grupo "Meses" (12 caixas; nenhuma marcada = ano inteiro; "Ver o ano inteiro" desmarca). Na URL: `ano`, `meses` (`10,11`), `categoria`, `tipo`.
- Acima da tabela: "Consumo de <período>" e "N itens com consumo · N saídas registradas".
- Colunas: Item (link; marca "Inativo") · Categoria · Unidade · um mês por coluna (só com mais de um mês) · Total usado. Sem linha de soma geral: as unidades são diferentes. Linhas compactas abaixo de `md`.
- Rodapé: "O consumo é a soma das saídas registradas. Entradas e ajustes de contagem não entram.".
- "Baixar PDF" (gerado no navegador, A4, itens agrupados por categoria; deitado com mais de 3 meses) e "Exportar planilha" (`consumo-almoxarifado-AAAA[-MM_MM].csv`). Desligados sem itens ou enquanto o período novo carrega.
- Estados: carregando, vazio ("Nenhuma saída neste período." + "Limpar filtros"), erro.

## Textos fixos (em `features/inventory/messages.ts`)

Todas as mensagens de BR vêm do `data-model.md` (BR-090 a BR-100), idênticas às do servidor. Rótulos dos enums no mesmo arquivo. Sem texto solto nos componentes.

## Acessibilidade (verificada com axe e teclado)

- Cada filtro com `label` visível; a busca com `type=search` e rótulo.
- Selo "Repor" não depende só de cor: tem texto.
- Quantidades com unidade por extenso para leitor de tela ("25 pacotes", não "25 pct").
- Diálogos com `aria-labelledby`, foco preso e `Esc` para fechar; alvos de toque ≥ 44 px; foco visível de 3 px.
- Tabela com `caption` (visualmente oculta) e cabeçalhos `th scope="col"`.
