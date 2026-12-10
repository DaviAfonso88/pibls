# ADR-030 — Almoxarifado: exclusão de item sem movimentação

- **Status:** Aceita
- **Data:** 2026-12-10 (pedido do responsável)
- **Altera:** ADR-029, na parte "itens nunca são excluídos" (BR-098)

## Contexto

A ADR-029 só permitia desativar um item. Um cadastro feito por engano (nome errado, item repetido com outra grafia, teste) ficava para sempre na lista de inativos, e antes disso exigia zerar o saldo com uma saída ou um ajuste que nunca aconteceram, sujando as movimentações e o relatório de consumo. O responsável pediu que seja possível excluir um item.

## Decisão

Quem tem `estoque.write` pode excluir um item **sem entrada, saída ou ajuste** (BR-102), ativo ou inativo, com qualquer saldo.

- O saldo inicial é parte do cadastro e não conta como movimentação.
- A exclusão é definitiva: apaga o item e o histórico dele (cadastro, saldo inicial, alterações, desativações e reativações), na mesma transação e com a linha do item travada.
- Quem excluiu, quando e os dados do item ficam em `audit_logs` (`inventory_item.deleted`), como nas outras exclusões do painel.
- Item com movimentação continua só podendo ser desativado (BR-096), e o histórico dele continua só de inclusão (BR-098).
- `DELETE /api/admin/inventory/items/{id}`: 204; 409 `ITEM_HAS_MOVEMENTS`.
- Não há mudança de schema: as chaves `ON DELETE RESTRICT` ficam, e a Action apaga o histórico antes do item. O teste de arquitetura admite essa escrita só em `DeleteInventoryItem`.

## Alternativas consideradas

- **Ocultar qualquer item** (exclusão lógica, mantendo o histórico): para um item já usado, a desativação já faz isso.
- **Apagar qualquer item com o histórico:** mudaria os relatórios de consumo de meses passados e perderia quem movimentou o quê.

## Consequências

- *Positivas:* o cadastro errado sai sem deixar lançamentos fictícios, e o nome fica livre.
- *Negativas:* o "Saldo inicial" de um item excluído deixa de aparecer na lista de movimentações; o rastro dele fica só na auditoria, que expira em 24 meses.
