# ADR-029 — Almoxarifado: módulo `Inventory`, papel `ALMOXARIFADO` e histórico do estoque

- **Status:** Aceita
- **Data:** 2026-11-30 (pedido do responsável)

## Contexto

A igreja quer controlar no painel o material e o patrimônio (papel, caneta, copos, vasilhas, cadeiras, sofás, produtos de limpeza), com quem cadastrou, alterou e movimentou cada item, e um papel próprio para quem cuida do almoxarifado. Nada disso existe na arquitetura: não há módulo, tabela, permissão nem papel que o cubra. A especificação é a `specs/002-controle-estoque-almoxarifado/`.

## Decisão

**Módulo.** Novo contexto **Inventory (Almoxarifado)**, o sétimo: `backend/app/Modules/Inventory` e `frontend/app/features/inventory`. Depende só de `Access` (autor das ocorrências) e de `Platform` (auditoria). Nenhum módulo depende dele.

**Permissões e papel.**

| Chave | Concede |
|---|---|
| `estoque.read` | Consultar o estoque: lista, itens, histórico, movimentações e exportação |
| `estoque.write` | Gerenciar o estoque: cadastrar, editar, desativar, reativar e movimentar. Também libera a consulta |

| Papel | Permissões |
|---|---|
| `ALMOXARIFADO` | `estoque.read`, `estoque.write` |

- O catálogo passa de 14 para **16** chaves e os papéis de referência, de 7 para **8**. Os 7 papéis anteriores não mudam.
- **Seed e migration**, como na ADR-028: `database/data/initial_content.php` traz as chaves e o papel (bancos novos) e a migration `2026_12_01_100000_add_inventory_permissions_and_role` os acrescenta (`insertOrIgnore`, idempotente, com `down()`) em bancos que já têm o seed. A BR-077 continua valendo: nenhum código da aplicação escreve nessas tabelas.
- **Ninguém recebe o papel sozinho.** O administrador técnico o concede em `user_permissions`, pelo phpMyAdmin. Para só consultar, concede apenas `estoque.read`.

**Dados.** Duas tabelas:

- `inventory_items`: o item, com o saldo gravado (`quantity`) e uma `version` para a edição concorrente;
- `inventory_history`: um livro único, **só de inclusão**, com as movimentações (saldo inicial, entrada, saída, ajuste) e as ocorrências de cadastro (cadastro, alteração, desativação, reativação), cada uma com autor e data. Não expira.

**Concorrência.**

- Movimentação: transação com a linha do item travada (`SELECT … FOR UPDATE`), o mesmo padrão da garantia de vagas (BR-021). O saldo nunca fica negativo.
- Alteração dos dados: a requisição envia a `version` lida; se for diferente da gravada, responde 409 `EDIT_CONFLICT`. A movimentação não muda a versão.

As regras são a BR-090 a BR-100 (`architecture.md` → Business Rules).

## Alternativas consideradas

- **Dentro de `Content`:** misturaria um domínio interno, sem nada público, com o conteúdo que gera os snapshots.
- **Dentro de `Platform`:** `Platform` não pode depender de `Access`, e o histórico precisa do autor.
- **Uma permissão só:** não permitiria liberar a consulta sem a edição.
- **Dar `estoque.read` à Secretaria ou à Pastoral por padrão:** não foi pedido; ampliaria acesso sem decisão.
- **Duas tabelas de histórico** (movimentações e alterações): o histórico do item exigiria `UNION` e paginação mais difícil, sem ganho nesta escala.
- **`audit_logs` como histórico:** é expurgado em 24 meses, e o histórico do estoque não pode expirar.
- **Saldo calculado por `SUM` a cada leitura:** a lista com filtro "abaixo do mínimo" agregaria todo o histórico a cada página.
- **Última gravação vence** na edição: sobrescreveria a alteração de outra pessoa sem aviso.

## Consequências

- *Positivas:* o patrimônio passa a ter controle com autoria; a feature não toca o site público nem o orçamento de JS; não há dependência nova, e-mail, cron ou serviço externo.
- *Negativas:* mais um módulo para manter; a Constituição é emendada para a versão 1.1.0 (Princípio III passa a listar `Inventory`); um lançamento errado não se apaga, corrige-se com uma nova movimentação.
- *A observar:* a observação da movimentação é texto livre da equipe. A tela orienta a não registrar dado pessoal, e o texto nunca vai para log, Sentry ou `audit_logs`.
