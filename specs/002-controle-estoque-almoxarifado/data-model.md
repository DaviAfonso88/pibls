# Data Model: Controle de estoque do almoxarifado

**Feature**: `002-controle-estoque-almoxarifado` | **Date**: 2026-11-30 | **Decisões**: [research.md](./research.md)

> Convenções do `architecture.md` (Database Strategy): MySQL 5.7.8+ e 8.0 com o mesmo schema, `utf8mb4`, datas em UTC, sem CTE, *window functions* ou índice funcional, migrations *expand/contract* com `down()`. Nomes de constraint e índice no padrão `uq_`, `idx_`, `fk_`. Esta feature só **acrescenta** tabelas e linhas de catálogo; nenhuma tabela existente muda de estrutura.

## Visão geral

```mermaid
erDiagram
    users ||--o{ inventory_items : "cadastrou (created_by) / alterou (updated_by)"
    users ||--o{ inventory_history : "registrou (actor_user_id)"
    inventory_items ||--o{ inventory_history : "histórico (item_id)"
    permissions ||--o{ role_templates : "estoque.read, estoque.write"
```

| Agregado (raiz) | Contém | Módulo | Ciclo de vida |
|---|---|---|---|
| `InventoryItem` | `InventoryHistoryEntry` (só inclusão) | Inventory | Criado e editado no painel; desativado e reativado; excluído só sem entrada, saída ou ajuste (BR-102) |

O item e o histórico mudam juntos, numa transação, com a linha do item travada (R-04). Por isso o histórico é parte do agregado do item, como `LeadActivity` é do `Lead`.

## Tabela `inventory_items`

| Coluna | Tipo | Nulo | Default | Descrição |
|---|---|---|---|---|
| `id` | BIGINT UNSIGNED | Não | AI | PK |
| `name` | VARCHAR(120) | Não | — | Nome exibido, `trim` e espaços colapsados; 2 a 120 caracteres |
| `name_normalized` | VARCHAR(120) | Não | — | Minúsculas, sem acentos, espaços colapsados (R-06). Único |
| `category` | VARCHAR(30) | Não | — | `InventoryCategory` |
| `kind` | VARCHAR(20) | Não | — | `InventoryItemKind`: `CONSUMO`, `PATRIMONIO` |
| `unit` | VARCHAR(20) | Não | — | `InventoryUnit` |
| `location` | VARCHAR(120) | Sim | NULL | Local de armazenamento, texto livre |
| `minimum_quantity` | INT UNSIGNED | Sim | NULL | Estoque mínimo; NULL = sem mínimo (BR-099) |
| `conservation_state` | VARCHAR(20) | Sim | NULL | `ConservationState`; só com `kind = PATRIMONIO` (BR-100) |
| `notes` | TEXT | Sim | NULL | Observações do item, até 1.000 caracteres |
| `quantity` | INT UNSIGNED | Não | 0 | Saldo atual. Só muda por movimentação (BR-091) |
| `is_active` | TINYINT(1) | Não | 1 | 0 = inativo (BR-095, BR-096) |
| `version` | INT UNSIGNED | Não | 1 | Sobe a cada alteração de dados, desativação ou reativação (BR-097) |
| `last_movement_at` | DATETIME | Sim | NULL | Data da última movimentação (UTC), para a exportação |
| `created_by` | BIGINT UNSIGNED | Não | — | FK → `users.id` |
| `updated_by` | BIGINT UNSIGNED | Não | — | FK → `users.id`; na criação, igual a `created_by` |
| `created_at`, `updated_at` | DATETIME | Sim | NULL | UTC. `updated_at` muda só com alteração de dados, desativação ou reativação (ver abaixo) |

**Constraints e índices**

- `uq_inventory_items_name (name_normalized)` — BR-090, também contra corrida entre dois cadastros.
- `fk_inventory_items_created_by (created_by → users.id) ON DELETE RESTRICT`; `fk_inventory_items_updated_by (updated_by → users.id) ON DELETE RESTRICT`.
- `idx_inventory_items_list (is_active, category, name_normalized)` — lista padrão (ativos, por nome) e filtro de categoria.
- `idx_inventory_items_location (location)` — filtro por local e lista de locais distintos.

**"Última alteração por"** (FR-019) = `updated_by` + `updated_at`. Para isso valer, a movimentação grava só `quantity` e `last_movement_at`, **sem tocar** `updated_at` nem `updated_by` (`$item->timestamps = false` na Action de movimentação). Quem movimentou aparece no histórico, não em "Última alteração".

## Tabela `inventory_history` (só inclusão)

| Coluna | Tipo | Nulo | Default | Descrição |
|---|---|---|---|---|
| `id` | BIGINT UNSIGNED | Não | AI | PK; desempate da ordem |
| `item_id` | BIGINT UNSIGNED | Não | — | FK → `inventory_items.id` ON DELETE RESTRICT (a exclusão da BR-102 apaga o histórico antes do item) |
| `kind` | VARCHAR(20) | Não | — | `InventoryHistoryKind` |
| `quantity_delta` | INT (com sinal) | Sim | NULL | Só movimentação: +entrada, −saída, ±ajuste, +saldo inicial |
| `balance_before` | INT UNSIGNED | Sim | NULL | Só movimentação |
| `balance_after` | INT UNSIGNED | Sim | NULL | Só movimentação; = `balance_before + quantity_delta` |
| `note` | VARCHAR(500) | Sim | NULL | Observação da movimentação (BR-094). Texto da equipe; nunca vai para log, Sentry ou auditoria |
| `changes` | JSON | Sim | NULL | Só ocorrência de dados: `{campo: {before, after}}`. No `CADASTRO`, `{campo: {before: null, after}}` |
| `actor_user_id` | BIGINT UNSIGNED | Não | — | FK → `users.id` ON DELETE RESTRICT. Quem fez |
| `created_at` | DATETIME | Não | — | UTC |

**Índices**

- `idx_inventory_history_item (item_id, id)` — histórico do item, do mais recente para o mais antigo (`ORDER BY id DESC`).
- `idx_inventory_history_kind_date (kind, created_at)` — lista geral de movimentações com filtro de tipo e período.
- `idx_inventory_history_actor (actor_user_id, created_at)` — filtro por quem registrou.
- `idx_inventory_history_date (created_at)` — filtro só por período.

**Regras de consistência**

- Linha de **movimentação** (`SALDO_INICIAL`, `ENTRADA`, `SAIDA`, `AJUSTE`): `quantity_delta`, `balance_before` e `balance_after` preenchidos; `changes` NULL.
- Linha de **dados** (`CADASTRO`, `ALTERACAO`, `DESATIVACAO`, `REATIVACAO`): as três colunas de quantidade e `note` NULL. `ALTERACAO` sempre com `changes` não vazio; alteração sem campo mudado não grava linha.
- Sem `UPDATE` nem `DELETE` em nenhum caminho da aplicação, salvo `DeleteInventoryItem` (BR-102) (BR-098; teste de arquitetura procura escrita fora de `insert`/`create` no model).
- O MySQL 5.7 ignora `CHECK`; as regras acima são garantidas pelas Actions e por teste.

## Enums

| Enum (PHP, `App\Modules\Inventory\Enums`) | Valores → rótulo pt-BR |
|---|---|
| `InventoryCategory` | `ESCRITORIO` Escritório e papelaria · `DESCARTAVEIS` Descartáveis · `COPA_COZINHA` Copa e cozinha · `LIMPEZA_HIGIENE` Limpeza e higiene · `MOBILIARIO` Mobiliário · `SOM_VIDEO_ELETRONICOS` Som, vídeo e eletrônicos · `DECORACAO_EVENTOS` Decoração e eventos · `FERRAMENTAS_MANUTENCAO` Ferramentas e manutenção · `OUTROS` Outros |
| `InventoryUnit` | `UNIDADE` Unidade · `PACOTE` Pacote · `CAIXA` Caixa · `RESMA` Resma · `ROLO` Rolo · `FRASCO` Frasco · `GALAO` Galão · `FARDO` Fardo · `PAR` Par · `JOGO` Jogo · `KIT` Kit |
| `InventoryItemKind` | `CONSUMO` Material de consumo · `PATRIMONIO` Patrimônio |
| `ConservationState` | `NOVO` Novo · `BOM` Bom · `REGULAR` Regular · `RUIM` Ruim |
| `InventoryHistoryKind` | `CADASTRO` Cadastro · `ALTERACAO` Alteração · `DESATIVACAO` Desativação · `REATIVACAO` Reativação · `SALDO_INICIAL` Saldo inicial · `ENTRADA` Entrada · `SAIDA` Saída · `AJUSTE` Ajuste de contagem |

`InventoryHistoryKind::isMovement()` = `SALDO_INICIAL`, `ENTRADA`, `SAIDA`, `AJUSTE`. `MovementType` (entrada da API) aceita só `ENTRADA`, `SAIDA`, `AJUSTE`: o saldo inicial nasce só do cadastro.

## Catálogo de permissões e papel (linhas, não estrutura)

| Tabela | Linhas novas |
|---|---|
| `permissions` | (`estoque.read`, "Consultar o estoque do almoxarifado (lista, itens, histórico, movimentações e exportação)", 0); (`estoque.write`, "Gerenciar o estoque do almoxarifado (cadastrar, editar, desativar, reativar e movimentar)", 0) |
| `role_templates` | (`ALMOXARIFADO`, `estoque.read`); (`ALMOXARIFADO`, `estoque.write`) |

Migration `2026_12_01_100000_add_inventory_permissions_and_role.php`: `insertOrIgnore` nas duas tabelas; `down()` apaga primeiro `role_templates` e depois `permissions` (só funciona sem `user_permissions` apontando para as chaves, o que vale em local e no CI). `database/data/initial_content.php` recebe as mesmas linhas para bancos novos. `PermissionKey` ganha `EstoqueRead` e `EstoqueWrite`; o teste que compara o enum com a tabela continua valendo.

## Regras de negócio (BR-090 a BR-100)

| ID | Regra | Escopo | Severidade | Mensagem (pt-BR) | Código |
|---|---|---|---|---|---|
| BR-090 | Nome único pela forma normalizada, entre ativos e inativos | `InventoryItem` | ERROR | "Já existe um item com este nome." / "Já existe um item inativo com este nome. Reative-o em vez de cadastrar outro." | 409 `DUPLICATE_ITEM_NAME` (com item inativo: `details` = `[{field: name, code: ITEM_INACTIVE, message}]`) |
| BR-091 | A quantidade só muda por movimentação. O cadastro com quantidade inicial > 0 grava `SALDO_INICIAL`. Para todo item, `quantity = SUM(quantity_delta)` do histórico | `InventoryItem` | — (invariante; teste obrigatório) | — | — |
| BR-092 | Entrada e saída: inteiro de 1 a 999.999. Ajuste: contada inteira de 0 a 999.999 e diferente do saldo | Movimentação | ERROR | "Informe uma quantidade inteira maior que zero." / "A quantidade contada é igual ao saldo atual. Não há o que ajustar." | 422 / 409 `NOTHING_TO_ADJUST` |
| BR-093 | O saldo nunca fica negativo nem passa de 999.999, verificado sob bloqueio da linha do item | Movimentação | ERROR | "Saldo insuficiente: há N em estoque." / "O saldo não pode passar de 999.999." | 409 `INSUFFICIENT_STOCK` / 409 `STOCK_LIMIT_EXCEEDED` |
| BR-094 | Observação até 500 caracteres; obrigatória no ajuste | Movimentação | ERROR | "A observação pode ter no máximo 500 caracteres." / "Explique o motivo do ajuste." | 422 |
| BR-095 | Item inativo não recebe movimentação | Movimentação | ERROR | "Este item está inativo. Reative-o para movimentar." | 409 `ITEM_INACTIVE` |
| BR-096 | Só desativa item com saldo zero | `InventoryItem` | ERROR | "Zere o saldo com uma saída ou um ajuste antes de desativar o item." | 409 `ITEM_HAS_STOCK` |
| BR-097 | Alteração de dados exige a `version` lida; diferente da gravada = conflito | `InventoryItem` | ERROR | "Este item foi alterado por outra pessoa enquanto você editava. Recarregue para ver a versão atual." | 409 `EDIT_CONFLICT` |
| BR-098 | Histórico só de inclusão; item com movimentação nunca é excluído | `InventoryHistoryEntry`, `InventoryItem` | — (invariante; teste de arquitetura e de rota) | — | `PATCH`/`DELETE` no histórico = 405/404 |
| BR-099 | Selo "Repor": item ativo, com mínimo definido e saldo ≤ mínimo | `InventoryItem` | WARNING | "Repor" / "N itens precisam de reposição" | — |
| BR-100 | Estado de conservação só para `PATRIMONIO`; ao mudar para `CONSUMO`, é apagado (e o valor anterior fica no histórico) | `InventoryItem` | ERROR (enviado com `CONSUMO`) | "O estado de conservação vale só para patrimônio." | 422 |
| BR-102 | Só exclui item sem entrada, saída ou ajuste; o histórico sai junto | `InventoryItem` | ERROR | "Este item já tem movimentações e não pode ser excluído. Use a desativação para tirá-lo da lista." | 409 `ITEM_HAS_MOVEMENTS` |
| BR-101 | O consumo de um período é a soma das saídas registradas, por mês do calendário de Brasília; entradas, saldo inicial e ajustes de contagem não contam | `InventoryHistoryEntry` | — (invariante; teste obrigatório) | — | — |

## Transições do item

```mermaid
stateDiagram-v2
    [*] --> Ativo: cadastro (CADASTRO + SALDO_INICIAL se > 0)
    Ativo --> Ativo: alteração de dados (ALTERACAO, version+1)
    Ativo --> Ativo: movimentação (ENTRADA, SAIDA, AJUSTE)
    Ativo --> Inativo: desativação, só com saldo 0 (DESATIVACAO, version+1)
    Inativo --> Ativo: reativação (REATIVACAO, version+1)
    Inativo --> Inativo: alteração de dados (ALTERACAO)
```

- Item inativo **pode** ter os dados corrigidos (ex.: local), mas não recebe movimentação (BR-095).
- Não há estado "excluído": a exclusão (BR-102) apaga a linha.

## Validação dos campos (Form Requests)

| Campo | Regras |
|---|---|
| `name` | obrigatório; string; `trim`; 2 a 120 caracteres depois de colapsar espaços |
| `category` | obrigatório; `Rule::enum(InventoryCategory::class)` |
| `kind` | obrigatório; `Rule::enum(InventoryItemKind::class)` |
| `unit` | obrigatório; `Rule::enum(InventoryUnit::class)` |
| `location` | opcional; string; até 120; vazio → NULL |
| `minimum_quantity` | opcional; inteiro 0..999.999; vazio → NULL |
| `conservation_state` | opcional; `Rule::enum(ConservationState::class)`; proibido com `kind = CONSUMO` (BR-100) |
| `notes` | opcional; string; até 1.000 |
| `initial_quantity` | só no cadastro; obrigatório; inteiro 0..999.999 |
| `version` | só na alteração; obrigatório; inteiro ≥ 1 |
| `type` (movimentação) | obrigatório; `ENTRADA`, `SAIDA` ou `AJUSTE` |
| `quantity` | com `ENTRADA`/`SAIDA`: obrigatório, inteiro 1..999.999 (BR-092) |
| `counted_quantity` | com `AJUSTE`: obrigatório, inteiro 0..999.999 (BR-092) |
| `note` | opcional; até 500; obrigatório com `AJUSTE` (BR-094) |

## Volume esperado

- Até ~2.000 itens e ~50.000 linhas de histórico em 5 anos (SC-006). Sem expurgo: o histórico não tem dado pessoal do público (FR-020). A lista paginada com os índices acima responde muito abaixo do p95 de leitura (800 ms).
