---
description: "Lista de tarefas do controle de estoque do almoxarifado (spec 002)"
---

# Tasks: Controle de estoque do almoxarifado

**Input**: Design documents from `/specs/002-controle-estoque-almoxarifado/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ (openapi.yaml, admin-screens.md), quickstart.md

**Tests**: **obrigatórios** neste projeto (Constituição, Princípio V). Em cada história, as tarefas de teste vêm **antes** da implementação e precisam falhar antes de existir o código. Toda BR (BR-090 a BR-100) tem teste com o id no nome, ex.: `it('BR-093 recusa saída maior que o saldo')`. Toda rota nova entra na matriz papel × rota (`backend/tests/Feature/Access/admin-routes.php`).

**Organization**: tarefas agrupadas por história da spec (US1 a US6). Cada fase termina com a sua tarefa de TestSprite (convenção em Notes).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência pendente)
- **[Story]**: história da spec (US1 a US6)
- Caminhos relativos à raiz do monorepo (`plan.md` → Project Structure)

## Path Conventions

- **Backend**: código em `backend/app/Modules/Inventory/…` e `backend/app/Shared/…`; testes em `backend/tests/{Unit,Feature,Arch}/…`.
- **Frontend**: código em `frontend/app/{features/inventory,features/access,routes/admin,shared}/…`; testes em `…/__tests__/*.test.ts(x)`.
- **Outros**: E2E em `e2e/specs/inventory.spec.ts`; carga em `load/`; documentação em `docs/{adr,runbooks,manual-do-painel}/…`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: esqueleto do módulo e da feature, e consulta à documentação da stack antes de codar (CLAUDE.md → Context7).

- [X] T001 Consultar o Context7 (`resolve-library-id` e `query-docs`, com a versão do projeto) para Laravel 13 (`lockForUpdate`, `insertOrIgnore`, `response()->streamDownload`, `Rule::enum`, `Rule::prohibitedIf`, `can:` com Policy em rota), TanStack Query 5 (`useMutation`, `invalidateQueries`), React Hook Form 7 + Zod 4 e React Router 7 (`useSearchParams`). Registrar APIs *deprecated* e sugestões de versão em `specs/002-controle-estoque-almoxarifado/research.md` → "Sugestões de versão (Context7)", sem subir versão
- [X] T002 [P] Criar o esqueleto do módulo: `backend/app/Modules/Inventory/InventoryServiceProvider.php` e `backend/app/Modules/Inventory/routes.php` (vazio, com o cabeçalho dos demais módulos); registrar o provider em `backend/bootstrap/providers.php` e `'Inventory'` na lista explícita de `backend/routes/api.php`
- [X] T003 [P] Criar `frontend/app/features/inventory/labels.ts` (rótulos pt-BR dos 5 enums de `data-model.md` e a unidade no singular e no plural: "1 pacote", "30 pacotes") e `frontend/app/features/inventory/messages.ts` (textos de `contracts/admin-screens.md` e mensagens BR-090 a BR-100); acrescentar `"inventory"` à lista `features` de `frontend/eslint.config.js`
- [X] T004 [P] Acrescentar as mensagens BR-090 a BR-100 em `backend/lang/pt_BR/business.php`, com o texto idêntico ao de `data-model.md`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: decisão registrada, permissões e papel no banco, tabelas, enums, models, Policy e extrações para `Shared`. **Nenhuma história começa antes desta fase.**

### Governança (mesmo PR do código, Constituição Princípio I)

- [X] T005 Escrever `docs/adr/0029-almoxarifado-modulo-inventory.md` no formato da ADR-028: contexto, decisão (módulo `Inventory`, chaves `estoque.read`/`estoque.write`, papel `ALMOXARIFADO`, livro `inventory_history`, bloqueio de linha e `version`; research R-01 a R-05), alternativas e consequências
- [X] T006 Atualizar `docs/architecture.md`: Domain Model (contexto Inventory, agregado `InventoryItem` + `InventoryHistoryEntry`, dependências, diagrama), CAP-21 "Gerenciar almoxarifado", catálogo com 16 chaves e matriz com a coluna `ALMOXARIFADO`, enums `RoleCode`/`PermissionKey`, schema de `inventory_items` e `inventory_history` + diagrama ER, BR-090 a BR-100 (as linhas da tabela já entraram com a T004, porque o `LangTest` a compara com `business.php`), códigos 409 novos em API Standards, contratos "Painel — almoxarifado", tabela de rotas do frontend, lista de `AuditAction`, glossário (Almoxarifado, Item, Movimentação, Ajuste de contagem) e o índice de ADRs
- [X] T007 Emendar `.specify/memory/constitution.md` para a versão 1.1.0 (Princípio III passa a listar o módulo `Inventory`; Sync Impact Report atualizado) e acrescentar `Inventory` à lista de módulos em `CLAUDE.md` → Project Structure

### Testes da fundação (escrever primeiro; devem falhar)

- [X] T008 [P] Testes da migration de permissões em `backend/tests/Feature/Inventory/InventoryPermissionsMigrationTest.php`: as chaves `estoque.read` e `estoque.write` e as duas linhas de `ALMOXARIFADO` existem; rodar o `up()` duas vezes não duplica; o `down()` remove só o que acrescentou; os 7 papéis antigos ficam iguais; `PermissionKey::cases()` bate com a tabela (16 chaves)
- [X] T009 [P] Estender `backend/tests/Arch/ArchitectureTest.php`: `'Inventory' => ['Access', 'Platform']` em `MODULE_DEPENDENCIES`; `App\Modules\Inventory` na lista que `Platform` não pode usar; `it('BR-098 …')` com busca textual (como `permissionWrites`) de `update`/`delete`/`save`/`fill` sobre `InventoryHistoryEntry` em `backend/app`; a regra da BR-077 continua cobrindo `app/Modules/Inventory`
- [X] T010 [P] Testes unitários em `backend/tests/Unit/Inventory/EnumsTest.php` (valores e `label()` dos 5 enums; `InventoryHistoryKind::isMovement()`), `backend/tests/Unit/Shared/TextNormalizerTest.php` (caixa, acentos, espaços colapsados) e `backend/tests/Unit/Shared/CsvLineTest.php` (`;`, aspas, quebra de linha, *CSV injection* com `=`, `+`, `-`, `@`, número com vírgula)
- [X] T011 [P] Teste `it('BR-098 o histórico do item é só de inclusão')` em `backend/tests/Feature/Inventory/HistoryAppendOnlyTest.php`: `update()`, `save()` de uma linha existente e `delete()` em `InventoryHistoryEntry` lançam exceção e não mudam o banco

### Implementação da fundação

- [X] T012 Migration `backend/database/migrations/2026_12_01_100000_add_inventory_permissions_and_role.php` (`insertOrIgnore` em `permissions` e `role_templates`; `down()` apaga `role_templates` e depois `permissions`; idempotente) e as mesmas linhas em `backend/database/data/initial_content.php`, seguindo a ADR-028. Nenhum código em `app/` escreve nessas tabelas (BR-077)
- [X] T013 [P] Casos `EstoqueRead = 'estoque.read'` e `EstoqueWrite = 'estoque.write'` em `backend/app/Modules/Access/Authorization/PermissionKey.php` (docblock: 16 chaves)
- [X] T014 [P] `"estoque.read"` e `"estoque.write"` em `PERMISSION_KEYS` e a constante `SEE_INVENTORY` em `frontend/app/features/access/permissions.ts` (docblock: 16 chaves)
- [X] T015 Migrations `backend/database/migrations/2026_12_01_100010_create_inventory_items_table.php` e `backend/database/migrations/2026_12_01_100020_create_inventory_history_table.php` conforme `data-model.md` (colunas, `uq_inventory_items_name`, índices `idx_*`, FKs `fk_*` com `RESTRICT`, `down()`), só com recursos do MySQL 5.7
- [X] T016 [P] Enums em `backend/app/Modules/Inventory/Enums/`: `InventoryCategory.php`, `InventoryUnit.php`, `InventoryItemKind.php`, `ConservationState.php` e `InventoryHistoryKind.php` (com `isMovement()` e `movements()`), cada um com `label()` em pt-BR
- [X] T017 Models `backend/app/Modules/Inventory/Models/InventoryItem.php` (casts de enum, `history()`, `createdBy()`, `updatedBy()`) e `backend/app/Modules/Inventory/Models/InventoryHistoryEntry.php` (`UPDATED_AT = null`; cast de `changes` para array; eventos `updating` e `deleting` lançam `LogicException`, BR-098)
- [X] T018 [P] Factories `backend/database/factories/InventoryItemFactory.php` e `backend/database/factories/InventoryHistoryEntryFactory.php` (nomes pt-BR plausíveis; estado que cria o item já com `CADASTRO` e `SALDO_INICIAL` coerentes com o saldo)
- [X] T019 `backend/app/Modules/Inventory/Policies/InventoryItemPolicy.php` (`viewAny` e `view` = `estoque.read` **ou** `estoque.write`; `manage` = `estoque.write`), registrada em `backend/app/Modules/Inventory/InventoryServiceProvider.php`
- [X] T020 [P] Extrair `backend/app/Shared/Support/TextNormalizer.php` (de `PersonName::normalized()`) e `backend/app/Shared/Support/CsvLine.php` (de `RegistrationsExport::line()`/`cell()`); fazer `backend/app/Shared/ValueObjects/PersonName.php` e `backend/app/Modules/Events/Export/RegistrationsExport.php` usá-los, sem mudar comportamento (rodar os testes de Events e Shared antes e depois)
- [X] T021 [P] Casos novos em `backend/app/Modules/Platform/Audit/AuditAction.php`: `inventory_item.created`, `inventory_item.updated`, `inventory_item.deactivated`, `inventory_item.reactivated`, `inventory.exported`
- [X] T022 `ALMOXARIFADO` em `ROLE_CODES` de `backend/tests/Pest.php`; em `backend/database/seeders/LocalDevelopmentSeeder.php`, os usuários `almoxarifado@pibls.test` (papel `ALMOXARIFADO`) e `consulta-estoque@pibls.test` (só `estoque.read`, `role_code` `TESTE`), com a senha de `TEST_USERS_PASSWORD`
- [X] T023 Rodar Pest (`--filter="Inventory|Arch|Access"`), Pint e PHPStan, e `php artisan migrate:fresh && php artisan migrate:rollback && php artisan migrate` no Docker para conferir os `down()`
- [X] T024 TestSprite da fundação (fecha também a Fase 1, que não tem comportamento testável): `testsprite_bootstrap` (backend), plano de backend com 2 casos (login de `almoxarifado@pibls.test` → `GET /api/auth/me` traz `estoque.read` e `estoque.write`; `pastoral@pibls.test` não traz), `testsprite_generate_code_and_execute` com `testIds` desses casos, conferência em `testsprite_open_test_result_dashboard`

**Checkpoint**: a ADR-029 e a emenda estão escritas; as permissões, as tabelas e a Policy existem; a suíte continua verde. As histórias podem começar.

---

## Phase 3: User Story 1 - Responsável pelo almoxarifado cadastra e organiza os itens (Priority: P1) 🎯 MVP

**Goal**: cadastrar, editar, desativar, reativar, buscar e filtrar itens, com a área visível só para quem tem acesso ao estoque.

**Independent Test**: com `almoxarifado@pibls.test`, cadastrar dez itens variados, editar um e desativar outro com saldo zero; conferir lista, busca e filtros. Com `pastoral@pibls.test`, conferir que a área não aparece e é recusada pelo endereço direto (spec, História 1).

### Tests for User Story 1

- [X] T025 [P] [US1] Testes de `POST /api/admin/inventory/items` em `backend/tests/Feature/Inventory/CreateItemTest.php`: 201 com `CADASTRO` e `SALDO_INICIAL`, `created_by`/`updated_by` e auditoria `inventory_item.created` com `label` (sem `name`); `BR-090` com caixa e acentos diferentes (409 `DUPLICATE_ITEM_NAME`) e com item inativo (`details[0].code = ITEM_INACTIVE`); `BR-091` (quantidade inicial 0 não grava `SALDO_INICIAL`; saldo = soma do histórico); `BR-100` (estado de conservação com `CONSUMO` → 422); 422 de cada campo
- [X] T026 [P] [US1] Testes de `PATCH /api/admin/inventory/items/{id}` em `backend/tests/Feature/Inventory/UpdateItemTest.php`: muda só o enviado; `quantity` e `initial_quantity` são recusados (422); `BR-097` com `version` antiga → 409 `EDIT_CONFLICT` sem gravar; sem mudança não grava `ALTERACAO` nem sobe a versão; `ALTERACAO` com `changes` só dos campos alterados; `BR-100` ao mudar para `CONSUMO` apaga o estado; `BR-090` ao renomear; 404
- [X] T027 [P] [US1] Testes de desativação e reativação em `backend/tests/Feature/Inventory/ActivationTest.php`: `BR-096` com saldo > 0 → 409 `ITEM_HAS_STOCK`; com saldo 0 → inativo, `DESATIVACAO`, `version + 1`, auditoria; reativar → `REATIVACAO`; repetir a ação não grava ocorrência nova; 404
- [X] T028 [P] [US1] Testes de `GET /api/admin/inventory/items` em `backend/tests/Feature/Inventory/ListItemsTest.php`: padrão só ativos, ordem por nome, 25 por página; `q` sem diferenciar caixa e acento ("copo plastico" acha "Copo Plástico"); filtros `category`, `kind`, `location`, `status`; `meta.locations` distintos e em ordem alfabética
- [X] T029 [US1] Acrescentar à tabela `backend/tests/Feature/Access/admin-routes.php` as rotas da US1 (`GET` e `POST items`, `GET` e `PATCH items/{item}`, `POST items/{item}/deactivate` e `/reactivate`): leitura com `permissions` `['estoque.read', 'estoque.write']`, escrita com `['estoque.write']`, `body` válido nas escritas e `make` criando o item
- [X] T030 [P] [US1] Vitest em `frontend/app/features/inventory/__tests__/item-form.test.tsx` (campos de `admin-screens.md` §2; estado de conservação só com Patrimônio; quantidade inicial só no cadastro; aviso de troca de unidade; erros `DUPLICATE_ITEM_NAME`, com o link do inativo, e `EDIT_CONFLICT` pelo MSW) e `frontend/app/features/inventory/__tests__/item-list.test.tsx` (filtros ↔ URL em pt-BR, estados vazio, vazio com filtro e erro, cartões abaixo de `md`, selo "Inativo")
- [X] T031 [P] [US1] Vitest do menu e do atalho em `frontend/app/features/access/__tests__/panel.test.tsx`: "Almoxarifado" no grupo "Igreja" com `estoque.read` ou `estoque.write`; ausente sem as duas
- [X] T032 [P] [US1] E2E em `e2e/specs/inventory.spec.ts` (bloco US1): entrar como almoxarifado, cadastrar, buscar sem acento, editar, desativar com saldo 0; `pastoral@pibls.test` sem o menu e com "Você não tem acesso a esta área" em `/admin/almoxarifado`; axe sem *serious*/*critical* na lista e no formulário

### Implementation for User Story 1

- [X] T033 [P] [US1] Form Requests em `backend/app/Modules/Inventory/Http/Requests/`: `InventoryItemRules.php` (regras comuns do `data-model.md`), `StoreInventoryItemRequest.php` (`initial_quantity` obrigatório), `UpdateInventoryItemRequest.php` (`version` obrigatório; `quantity` e `initial_quantity` proibidos) e `ListInventoryItemsRequest.php`; `authorize()` pela `InventoryItemPolicy`
- [X] T034 [P] [US1] `backend/app/Modules/Inventory/Support/ItemChanges.php`: diferença `{campo: {before, after}}` dos campos editáveis, com os enums crus; e a versão para a auditoria (`name` vira `label`, `notes` fica de fora)
- [X] T035 [US1] `backend/app/Modules/Inventory/Actions/CreateInventoryItem.php`: normaliza o nome com `TextNormalizer`; BR-090 (consulta prévia + captura da violação de `uq_inventory_items_name` → `BusinessRuleException('DUPLICATE_ITEM_NAME')`); grava o item, `CADASTRO` e, se a quantidade inicial for > 0, `SALDO_INICIAL`; audita; tudo numa transação
- [X] T036 [US1] `backend/app/Modules/Inventory/Actions/UpdateInventoryItem.php`: `lockForUpdate`; BR-097 (`version`); BR-090; BR-100; `ItemChanges`; grava `ALTERACAO`, `version + 1`, `updated_by` e a auditoria `inventory_item.updated`, numa transação
- [X] T037 [P] [US1] `backend/app/Modules/Inventory/Actions/DeactivateInventoryItem.php` (BR-096, `DESATIVACAO`) e `backend/app/Modules/Inventory/Actions/ReactivateInventoryItem.php` (`REATIVACAO`), com `lockForUpdate`, `version + 1`, auditoria e idempotência
- [X] T038 [P] [US1] `backend/app/Modules/Inventory/Actions/ListInventoryItems.php`: busca em `name_normalized`, filtros, `status`, ordem por nome, paginação de 25 (máx. 100) e `meta.locations`
- [X] T039 [US1] Resources `backend/app/Modules/Inventory/Http/Resources/InventoryItemListResource.php` e `backend/app/Modules/Inventory/Http/Resources/InventoryItemDetailResource.php` (autores com `is_active`, `version`, datas ISO 8601 UTC), conforme `contracts/openapi.yaml`
- [X] T040 [US1] `backend/app/Modules/Inventory/Http/Controllers/AdminInventoryItemsController.php` (`index`, `store`, `show`, `update`, `deactivate`, `reactivate`) e as rotas em `backend/app/Modules/Inventory/routes.php` sob `PanelMiddleware::STACK`, leitura com `can:viewAny`/`can:view` da Policy e escrita com `can:estoque.write`, nomes `admin.inventory.items.*`, `whereNumber('item')`
- [X] T041 [US1] Exportar o contrato (`php artisan scramble:export --path=../docs/openapi.json`), regenerar `frontend/app/shared/api-types.ts` (`npm run api:types`) e conferir contra `specs/002-controle-estoque-almoxarifado/contracts/openapi.yaml`
- [X] T042 [P] [US1] `frontend/app/features/inventory/schemas.ts` (Zod do item, espelhando o Form Request) e `frontend/app/features/inventory/api.ts` (queries `['inventory','items',filtros]` e `['inventory','item',id]`; mutations de criar, editar, desativar e reativar; tradução dos filtros da URL em pt-BR para os parâmetros da API)
- [X] T043 [US1] Componentes `frontend/app/features/inventory/components/item-list.tsx` (tabela a partir de `md` e cartões abaixo, filtros, paginação, estados) e `frontend/app/features/inventory/components/item-form.tsx` (React Hook Form + Zod, `admin-screens.md` §2), usando a skill `web-design-guidelines` antes de codar e na revisão; registrar no resumo que não há board no canvas (R-09)
- [X] T044 [US1] Componente `frontend/app/features/inventory/components/item-detail.tsx`: quantidade em destaque com a unidade, selos, dados do item, ações "Editar", "Desativar" e "Reativar" com `confirm-dialog`, e a tela "Item não encontrado"
- [X] T045 [US1] Telas `frontend/app/routes/admin/almoxarifado.tsx` (guard `SEE_INVENTORY`), `frontend/app/routes/admin/almoxarifado-form.tsx` (guard `estoque.write`; novo e editar) e `frontend/app/routes/admin/almoxarifado-item.tsx` (guard `SEE_INVENTORY`); rotas lazy `almoxarifado`, `almoxarifado/novo`, `almoxarifado/:id` e `almoxarifado/:id/editar` em `frontend/app/routes/admin/app.tsx`, antes do `*`
- [X] T046 [US1] Item "Almoxarifado" (`PackageIcon`, `permission: SEE_INVENTORY`) no grupo "Igreja" de `frontend/app/features/access/components/admin-nav.tsx`, o rótulo em `frontend/app/features/access/messages.ts` e o atalho em `frontend/app/routes/admin/inicio.tsx`
- [X] T047 [P] [US1] Uns 15 itens de exemplo (papel A4, caneta, copo plástico, detergente, cadeira, sofá, vasilha…) criados por `CreateInventoryItem` em `backend/database/seeders/LocalDevelopmentSeeder.php`
- [X] T048 [US1] Rodar os portões (Pest `--filter=Inventory` e a matriz de autorização, Pint, PHPStan, typecheck, lint, test, build, `bundle:check`, Playwright do bloco US1) e o roteiro 1, 2, 8 e 10 de `quickstart.md`
- [X] T049 [US1] TestSprite da fase: `testsprite_bootstrap` (frontend, depois backend), planos com os casos de cadastro, BR-090, lista e filtros, desativação e acesso negado, `testsprite_generate_code_and_execute` com `testIds` limitados, conferência no dashboard

**Checkpoint**: MVP — o almoxarifado tem cadastro e lista funcionando, com acesso restrito. Já pode ser demonstrado em homologação.

---

## Phase 4: User Story 2 - Responsável registra entradas, saídas e ajustes de contagem (Priority: P1)

**Goal**: movimentar o saldo com entrada, saída e ajuste, sem nunca deixá-lo negativo.

**Independent Test**: registrar entradas, saídas e ajustes, uma saída maior que o saldo e saídas simultâneas do mesmo item; o saldo é sempre a soma das movimentações e nunca fica negativo (spec, História 2).

### Tests for User Story 2

- [X] T050 [P] [US2] Testes de `POST /api/admin/inventory/items/{id}/movements` em `backend/tests/Feature/Inventory/RecordMovementTest.php`: entrada, saída e ajuste (+ e −) com `quantity_delta`, `balance_before`, `balance_after`, autor e `updated_at`/`updated_by` do item inalterados; `BR-092` (0, negativo, decimal, texto, acima de 999.999; ajuste igual ao saldo → 409 `NOTHING_TO_ADJUST`); `BR-093` (saída maior que o saldo → 409 `INSUFFICIENT_STOCK` com "há N em estoque"; entrada que passa de 999.999 → 409 `STOCK_LIMIT_EXCEEDED`); `BR-094` (observação acima de 500; ajuste sem observação); `BR-095` (item inativo → 409 `ITEM_INACTIVE`); `BR-091` (saldo = soma do histórico depois de uma sequência de 30 movimentações); 404
- [X] T051 [P] [US2] Teste `it('BR-093 nunca deixa o saldo negativo com 10 saídas simultâneas')` em `backend/tests/Feature/Inventory/ConcurrentMovementsTest.php`, com processos paralelos do script novo `backend/tests/Support/inventory-withdraw.php` (mesmo modelo de `register-for-event.php`): saldo 3 e 10 saídas de 1 → 3 aceitas, 7 recusadas, saldo 0 e soma do histórico igual ao saldo
- [X] T052 [US2] Acrescentar `POST items/{item}/movements` (`['estoque.write']`, `body` de entrada válida) em `backend/tests/Feature/Access/admin-routes.php`
- [X] T053 [P] [US2] Vitest em `frontend/app/features/inventory/__tests__/movement-dialog.test.tsx`: os três modos; "Saldo depois" e a diferença do ajuste em tempo real; observação obrigatória no ajuste; recusa no cliente acima do saldo; erros 409 do MSW dentro do diálogo; foco no campo ao abrir e de volta no botão ao fechar
- [X] T054 [P] [US2] E2E em `e2e/specs/inventory.spec.ts` (bloco US2): entrada, saída, saída maior que o saldo, ajuste sem e com observação; axe no diálogo aberto

### Implementation for User Story 2

- [X] T055 [P] [US2] `backend/app/Modules/Inventory/Http/Requests/RecordMovementRequest.php`: `type` em `ENTRADA`/`SAIDA`/`AJUSTE`; `quantity` obrigatório com entrada e saída; `counted_quantity` obrigatório com ajuste; `note` até 500 e obrigatória com ajuste (BR-092, BR-094); `authorize()` com `manage`
- [X] T056 [US2] `backend/app/Modules/Inventory/Actions/RecordMovement.php`: transação; `lockForUpdate` no item; BR-095; BR-092 (ajuste igual ao saldo); BR-093; grava a linha em `inventory_history`; atualiza `quantity` e `last_movement_at` com `$item->timestamps = false` (não muda `updated_at` nem `updated_by`)
- [X] T057 [US2] `backend/app/Modules/Inventory/Http/Resources/InventoryHistoryEntryResource.php` (autor com `is_active`) e `backend/app/Modules/Inventory/Http/Controllers/AdminInventoryMovementsController.php` (`store`, resposta `{entry, item}`) com a rota `admin.inventory.items.movements.store` em `backend/app/Modules/Inventory/routes.php`; exportar o OpenAPI e regenerar `frontend/app/shared/api-types.ts`
- [X] T058 [US2] `frontend/app/features/inventory/components/movement-dialog.tsx` (Dialog, React Hook Form + Zod em `schemas.ts`, mutation em `api.ts` invalidando item, histórico, lista, movimentações e resumo; `admin-screens.md` §4) e os botões "Entrada", "Saída" e "Ajuste de contagem" em `frontend/app/features/inventory/components/item-detail.tsx`, desabilitados com item inativo; skill `web-design-guidelines` antes e na revisão
- [X] T059 [P] [US2] Movimentações de exemplo (entradas, saídas e um ajuste, por `RecordMovement`) em `backend/database/seeders/LocalDevelopmentSeeder.php`
- [X] T060 [US2] Rodar os portões (Pest `--filter=Inventory` + matriz, Pint, PHPStan, frontend, Playwright do bloco US2) e o roteiro 3, 4 e 5 de `quickstart.md`
- [X] T061 [US2] TestSprite da fase: planos de frontend e backend com os casos de entrada, saída, saldo insuficiente e ajuste; execução com `testIds` limitados; conferência no dashboard

**Checkpoint**: o estoque se movimenta com saldo sempre correto. US1 e US2 funcionam juntas.

---

## Phase 5: User Story 3 - Cada item mostra quem cadastrou, quem alterou e quem movimentou (Priority: P1)

**Goal**: o histórico completo do item, com autor e data/hora em cada ocorrência, sem possibilidade de alteração.

**Independent Test**: dois usuários do papel de almoxarifado cadastram, alteram e movimentam o mesmo item; cada linha do histórico tem o autor certo e nenhuma pode ser alterada ou apagada (spec, História 3).

### Tests for User Story 3

- [X] T062 [P] [US3] Testes de `GET /api/admin/inventory/items/{id}/history` em `backend/tests/Feature/Inventory/ItemHistoryTest.php`: ordem do mais recente para o mais antigo, 25 por página com `meta`; os 8 tipos com os campos certos; `changes` da `ALTERACAO`; autor desativado com `is_active = false`; 404; e `it('BR-098 não existe rota para alterar ou excluir ocorrência nem item')` (`PATCH`/`DELETE` em `history/{id}` e `DELETE` em `items/{id}` → 404 ou 405, nada muda)
- [X] T063 [US3] Acrescentar `GET items/{item}/history` (`['estoque.read', 'estoque.write']`) em `backend/tests/Feature/Access/admin-routes.php`
- [X] T064 [P] [US3] Vitest em `frontend/app/features/inventory/__tests__/item-history.test.tsx` (rótulo por tipo; quantidade com sinal e unidade; "de 30 para 25"; alteração com os rótulos pt-BR dos enums, ex.: "Local: 'Cantina' → 'Almoxarifado'"; "(inativo)"; "Ver anteriores") e `frontend/app/features/inventory/__tests__/item-detail.test.tsx` ("Cadastrado por {nome} em {data, hora}" e "Última alteração por…" em `America/Sao_Paulo`)
- [X] T065 [P] [US3] E2E em `e2e/specs/inventory.spec.ts` (bloco US3): dois usuários do almoxarifado; autores corretos no histórico; nenhum botão de editar ou apagar ocorrência

### Implementation for User Story 3

- [X] T066 [US3] `backend/app/Modules/Inventory/Actions/ListItemHistory.php` (por `item_id`, `ORDER BY id DESC`, autor carregado junto), o método `history` em `backend/app/Modules/Inventory/Http/Controllers/AdminInventoryItemsController.php` e a rota `admin.inventory.items.history` em `backend/app/Modules/Inventory/routes.php`; exportar o OpenAPI e regenerar `frontend/app/shared/api-types.ts`
- [X] T067 [US3] `frontend/app/features/inventory/components/item-history.tsx` (query `['inventory','history',id]`, 25 por vez com "Ver anteriores", `admin-screens.md` §3) e as linhas de autoria em `frontend/app/features/inventory/components/item-detail.tsx`; skill `web-design-guidelines` antes e na revisão
- [X] T068 [US3] Rodar os portões e o roteiro 6 e 7 de `quickstart.md`
- [X] T069 [US3] TestSprite da fase: casos de histórico com dois autores e de edição simultânea (`EDIT_CONFLICT`); execução com `testIds` limitados; conferência no dashboard

**Checkpoint**: as três histórias P1 estão completas — cadastro, movimentação e histórico. É o mínimo para usar em produção.

---

## Phase 6: User Story 4 - Liderança consulta o estoque sem poder alterar (Priority: P2)

**Goal**: quem tem só `estoque.read` vê tudo e não altera nada; o diretório de usuários mostra o papel novo.

**Independent Test**: com `consulta-estoque@pibls.test`, conferir lista, itens e histórico sem botões de escrita, e a API recusando as escritas (spec, História 4).

### Tests for User Story 4

- [X] T070 [P] [US4] Testes em `backend/tests/Feature/Inventory/ReadOnlyAccessTest.php`: só com `estoque.read`, lista, item e histórico respondem 200 e toda escrita responde 403 sem mudar o banco; sem nenhuma das chaves, 403 em tudo (BR-076)
- [X] T071 [P] [US4] Caso em `backend/tests/Feature/Access/UserDirectoryTest.php`: um usuário do papel `ALMOXARIFADO` aparece com o papel e as permissões `estoque.read` e `estoque.write`
- [X] T072 [P] [US4] Vitest: `roleLabel('ALMOXARIFADO')` e `permissionAreas` ("Almoxarifado" e "Almoxarifado (só consulta)") em `frontend/app/features/access/__tests__/units.test.ts`; botões de escrita ocultos para `estoque.read` em `frontend/app/features/inventory/__tests__/read-only.test.tsx`
- [X] T073 [P] [US4] E2E em `e2e/specs/inventory.spec.ts` (bloco US4) com `consulta-estoque@pibls.test`: consulta sem botões de escrita e `/admin/almoxarifado/novo` com "Você não tem acesso a esta área"

### Implementation for User Story 4

- [X] T074 [US4] `ALMOXARIFADO: "Almoxarifado"` em `ROLE_LABELS` e a área "Almoxarifado" / "Almoxarifado (só consulta)" em `permissionAreas`, em `frontend/app/features/access/permissions.ts`
- [X] T075 [US4] Mostrar "Novo item", "Editar", "Desativar"/"Reativar" e os botões de movimentação só com `can("estoque.write")` em `frontend/app/features/inventory/components/item-list.tsx` e `frontend/app/features/inventory/components/item-detail.tsx`
- [X] T076 [US4] Rodar os portões e o roteiro 9 e 10 de `quickstart.md`
- [X] T077 [US4] TestSprite da fase: casos de consulta sem escrita (frontend) e de 403 nas escritas (backend); execução com `testIds` limitados; conferência no dashboard

**Checkpoint**: consulta separada de gestão; diretório de usuários atualizado.

---

## Phase 7: User Story 5 - Itens abaixo do mínimo aparecem em destaque (Priority: P2)

**Goal**: selo "Repor", filtro "Abaixo do mínimo" e o cartão de reposição no início do painel.

**Independent Test**: definir mínimos, registrar saídas até o mínimo e conferir o selo, o filtro e a contagem no início do painel (spec, História 5).

### Tests for User Story 5

- [X] T078 [P] [US5] Testes em `backend/tests/Feature/Inventory/RestockTest.php`: `it('BR-099 …')` com saldo igual e abaixo do mínimo (`needs_restock` verdadeiro), acima (falso), sem mínimo e inativo (nunca); filtro `below_minimum` na lista; `GET /api/admin/inventory/summary` com `below_minimum_count`
- [X] T079 [US5] Acrescentar `GET summary` (`['estoque.read', 'estoque.write']`) em `backend/tests/Feature/Access/admin-routes.php`
- [X] T080 [P] [US5] Vitest em `frontend/app/features/inventory/__tests__/restock.test.tsx`: selo "Repor" com texto (não só cor), caixa "Só abaixo do mínimo" ↔ `abaixo_do_minimo` na URL, cartão "1 item precisa de reposição" / "N itens precisam de reposição", nada com zero
- [X] T081 [P] [US5] E2E em `e2e/specs/inventory.spec.ts` (bloco US5): saídas até o mínimo, selo na lista, cartão no início do painel e o link para a lista filtrada

### Implementation for User Story 5

- [X] T082 [US5] Atributo `needs_restock` (BR-099) em `backend/app/Modules/Inventory/Models/InventoryItem.php`, `needs_restock` nos dois resources de item e o filtro `below_minimum` em `backend/app/Modules/Inventory/Actions/ListInventoryItems.php` e `backend/app/Modules/Inventory/Http/Requests/ListInventoryItemsRequest.php`
- [X] T083 [US5] `backend/app/Modules/Inventory/Actions/InventorySummary.php`, `backend/app/Modules/Inventory/Http/Controllers/AdminInventorySummaryController.php` e a rota `admin.inventory.summary` em `backend/app/Modules/Inventory/routes.php`; exportar o OpenAPI e regenerar `frontend/app/shared/api-types.ts`
- [X] T084 [US5] `frontend/app/features/inventory/components/restock-badge.tsx` (na lista e no detalhe), a caixa "Só abaixo do mínimo" em `frontend/app/features/inventory/components/item-list.tsx` e `frontend/app/features/inventory/components/restock-card.tsx` usado em `frontend/app/routes/admin/inicio-summary.tsx` (só com `SEE_INVENTORY`); skill `web-design-guidelines` antes e na revisão
- [X] T085 [US5] Rodar os portões e o roteiro 11 de `quickstart.md`
- [X] T086 [US5] TestSprite da fase: casos do selo, do filtro e do cartão; execução com `testIds` limitados; conferência no dashboard

**Checkpoint**: o almoxarifado avisa o que precisa ser comprado.

---

## Phase 8: User Story 6 - Equipe confere o estoque inteiro e acompanha as movimentações do período (Priority: P3)

**Goal**: lista geral de movimentações com filtros e exportação da lista de itens para o inventário anual.

**Independent Test**: filtrar movimentações por período, tipo, item e autor; exportar a lista e abri-la numa planilha em pt-BR (spec, História 6).

### Tests for User Story 6

- [X] T087 [P] [US6] Testes de `GET /api/admin/inventory/movements` em `backend/tests/Feature/Inventory/ListMovementsTest.php`: só os 4 tipos de movimentação; ordem e 25 por página; `from`/`to` pelo dia de `America/Sao_Paulo` (movimentação às 23h30 de Brasília conta no dia certo); `type`, `item_id`, `actor_id`; `meta.actors`; `to` antes de `from` → 422
- [X] T088 [P] [US6] Testes de `GET /api/admin/inventory/items/export.csv` em `backend/tests/Feature/Inventory/ExportItemsTest.php`: BOM, `;`, CRLF, cabeçalho e colunas na ordem do contrato, rótulos pt-BR, datas em Brasília, filtros aplicados, nome começando com `=` protegido, auditoria `inventory.exported` sem dado pessoal, 429 pelo `admin-export`, arquivo `almoxarifado-AAAAMMDD.csv`, liberado para `estoque.read`
- [X] T089 [US6] Acrescentar `GET movements` e `GET items/export.csv` (`['estoque.read', 'estoque.write']`) em `backend/tests/Feature/Access/admin-routes.php`
- [X] T090 [P] [US6] Vitest em `frontend/app/features/inventory/__tests__/movements-list.test.tsx` (filtros ↔ URL `de`, `ate`, `tipo`, `item`, `autor`; colunas; estados) e o botão "Exportar lista" com os filtros atuais em `frontend/app/features/inventory/__tests__/item-list.test.tsx`
- [X] T091 [P] [US6] E2E em `e2e/specs/inventory.spec.ts` (bloco US6): filtrar movimentações; baixar o CSV e conferir BOM e cabeçalho; axe na tela de movimentações

### Implementation for User Story 6

- [X] T092 [US6] `backend/app/Modules/Inventory/Http/Requests/ListMovementsRequest.php`, `backend/app/Modules/Inventory/Actions/ListMovements.php` (com o item resumido e `meta.actors`), o método `index` em `backend/app/Modules/Inventory/Http/Controllers/AdminInventoryMovementsController.php` e a rota `admin.inventory.movements.index` em `backend/app/Modules/Inventory/routes.php`
- [X] T093 [US6] `backend/app/Modules/Inventory/Support/InventoryItemsExport.php` (*streaming* com `CsvLine` e `lazyById`), o método `export` em `backend/app/Modules/Inventory/Http/Controllers/AdminInventoryItemsController.php` com a auditoria, e a rota `admin.inventory.items.export` com `throttle:admin-export`, declarada antes de `items/{item}` em `backend/app/Modules/Inventory/routes.php`; exportar o OpenAPI e regenerar `frontend/app/shared/api-types.ts`
- [X] T094 [US6] `frontend/app/features/inventory/components/movements-list.tsx`, a tela `frontend/app/routes/admin/almoxarifado-movimentacoes.tsx` (guard `SEE_INVENTORY`), a rota lazy `almoxarifado/movimentacoes` em `frontend/app/routes/admin/app.tsx` (antes de `almoxarifado/:id`) e o link "Movimentações" na lista; skill `web-design-guidelines` antes e na revisão
- [X] T095 [US6] Botão "Exportar lista" em `frontend/app/features/inventory/components/item-list.tsx` (download com os filtros atuais, para quem consulta e para quem gerencia)
- [X] T096 [US6] Rodar os portões e o roteiro 12 e 13 de `quickstart.md` (abrir o CSV no Excel em pt-BR)
- [X] T097 [US6] TestSprite da fase: casos de filtro de movimentações e de exportação; execução com `testIds` limitados; conferência no dashboard

**Checkpoint**: todas as histórias funcionam sozinhas e juntas.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: documentação para quem usa e para quem opera, desempenho, acessibilidade e fechamento da qualidade.

- [X] T098 [P] Escrever `docs/manual-do-painel/almoxarifado.md` em pt-BR simples: cadastrar um item, entrada, saída, ajuste de contagem, como corrigir um lançamento errado (nova movimentação), inventário anual com a lista exportada, o que não registrar na observação
- [X] T099 [P] Acrescentar a `docs/runbooks/provisionar-usuario.md` a seção do papel `ALMOXARIFADO` e da consulta avulsa (`estoque.read` com o papel de origem da pessoa), com o SQL de `quickstart.md` §5
- [X] T100 [P] Script k6 `load/inventory-list.js` e medição local do SC-006 com 2.000 itens e 50.000 ocorrências gerados pelas factories: p95 da lista, da busca e do filtro "abaixo do mínimo" ≤ 1 s, registrado no PR
- [X] T101 Revisar à mão a acessibilidade das 5 telas (teclado, leitor de tela, zoom de 200%, 360 px, alvos de 44 px) e revisá-las com a skill `web-design-guidelines`; corrigir em `frontend/app/features/inventory/components/` e registrar os achados no PR
- [X] T102 Conferir a cobertura (backend ≥ 80% em `backend/app/Modules/Inventory/{Actions,Policies,Enums}`; frontend ≥ 70% em `frontend/app/features/inventory`) e completar os testes que faltarem
- [X] T103 Rodar a suíte completa (`php -d memory_limit=1G ./vendor/bin/pest`, Pint, PHPStan, `npm run api:types:check`, typecheck, lint, test, build, `bundle:check`, Playwright completo) e o `quickstart.md` de ponta a ponta num banco limpo
- [X] T104 TestSprite final, antes do PR: reexecutar os planos das T049, T061, T069, T077, T086 e T097 contra o app local com dados fictícios e anexar o resultado ao PR
- [ ] T105 Validar em homologação (Definition of Done) e, depois do deploy em produção (segunda a quarta, 9h–18h), o administrador técnico concede o papel às pessoas indicadas pela liderança, pelo runbook `docs/runbooks/provisionar-usuario.md`

---

## Phase 10: User Story 7 - Fechamento do consumo por mês, meses ou ano (Priority: P3)

**Goal**: ver e baixar quanto foi usado de cada item no período (FR-026, FR-027, BR-101). Pedido depois da Phase 9; sem preços.

**Independent Test**: roteiro 14 e 15 de `quickstart.md`.

- [X] T106 [US7] `specs/002-controle-estoque-almoxarifado/` (spec, contratos, data-model, roteiro) e `docs/architecture.md`: história 7, FR-026, FR-027, BR-101 e as duas rotas
- [X] T107 [US7] Pest em `backend/tests/Feature/Inventory/ConsumptionReportTest.php` e as rotas em `backend/tests/Feature/Access/admin-routes.php`
- [X] T108 [US7] `ConsumptionReport` e `ExportConsumptionReport` (Actions), `ConsumptionReportRequest`, controller, resource e rotas; `docs/openapi.json` regenerado
- [X] T109 [US7] Vitest em `frontend/app/features/inventory/__tests__/consumption-{report,pdf}.test.ts*`
- [X] T110 [US7] Tela `/admin/almoxarifado/relatorio`, PDF (`features/inventory/consumption-pdf.ts`, `shared/lib/pdf.ts`) e botão na lista; revisão com `web-design-guidelines`
- [X] T111 [US7] E2E em `e2e/specs/inventory.spec.ts` (bloco US7) e `docs/manual-do-painel/almoxarifado.md`
- [X] T112 [US7] Rodar os portões
- [X] T113 [US7] TestSprite da fase: relatório por mês, filtros e recusa sem permissão; execução com `testIds` limitados; conferência no dashboard

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem dependências.
- **Foundational (Phase 2)**: depende do Setup. **Bloqueia todas as histórias.** T005 a T007 (ADR, arquitetura, Constituição) vão no mesmo PR do código.
- **US1 (Phase 3)**: depende só da Foundational. É o MVP.
- **US2 (Phase 4)**: depende da US1 (itens e tela de detalhe).
- **US3 (Phase 5)**: depende da US1 (ocorrências de cadastro e alteração) e da US2 (movimentações no histórico). Os testes do backend podem começar logo depois da US1.
- **US4 (Phase 6)**: depende da US1; fica completa depois da US3 (consulta do histórico).
- **US5 (Phase 7)**: depende da US2 (saídas que levam ao mínimo).
- **US6 (Phase 8)**: depende da US2 (movimentações existentes).
- **Polish (Phase 9)**: depois das histórias desejadas.

### User Story Dependencies (grafo)

```text
Setup → Foundational ─► US1 (MVP) ─┬─► US2 ─┬─► US3 ─► US4
                                    │        ├─► US5
                                    │        └─► US6
                                    └──────────► US4 (parcial, sem histórico)
                                                       └──► Polish
```

### Within Each User Story

- Testes primeiro: precisam falhar antes da implementação.
- Form Requests e Support → Actions → Resources e Controllers → rotas → OpenAPI e tipos → telas.
- A tabela `backend/tests/Feature/Access/admin-routes.php` é estendida em quase toda história; como é o mesmo arquivo, essas tarefas (T029, T052, T063, T079, T089) não são `[P]` entre si.
- `backend/app/Modules/Inventory/routes.php` e `AdminInventoryItemsController.php` também são compartilhados: as tarefas que os tocam rodam em sequência.
- História concluída = testes verdes + CI verde + TestSprite da fase passando.

### Parallel Opportunities

- **Setup**: T002, T003 e T004.
- **Foundational**: os testes T008 a T011 juntos; depois T013, T014, T016, T018, T020 e T021 juntos (arquivos diferentes); T005 a T007 em paralelo ao código.
- **Dentro de cada história**: todos os testes `[P]` juntos; no backend, Form Requests, `ItemChanges` e Actions de arquivos diferentes; o frontend (`schemas.ts`, `api.ts`, componentes) em paralelo ao backend depois que o contrato estiver exportado.
- **Entre histórias**: depois da US2, US5 e US6 são independentes entre si.

---

## Parallel Example: User Story 1

```bash
# Testes da US1 juntos (arquivos diferentes):
Task: "T025 CreateItemTest em backend/tests/Feature/Inventory/CreateItemTest.php"
Task: "T026 UpdateItemTest em backend/tests/Feature/Inventory/UpdateItemTest.php"
Task: "T027 ActivationTest em backend/tests/Feature/Inventory/ActivationTest.php"
Task: "T028 ListItemsTest em backend/tests/Feature/Inventory/ListItemsTest.php"
Task: "T030 item-form.test.tsx e item-list.test.tsx em frontend/app/features/inventory/__tests__/"
Task: "T032 E2E bloco US1 em e2e/specs/inventory.spec.ts"

# Depois, peças independentes do backend e do frontend:
Task: "T033 Form Requests em backend/app/Modules/Inventory/Http/Requests/"
Task: "T034 ItemChanges em backend/app/Modules/Inventory/Support/ItemChanges.php"
Task: "T038 ListInventoryItems em backend/app/Modules/Inventory/Actions/ListInventoryItems.php"
Task: "T042 schemas.ts e api.ts em frontend/app/features/inventory/"
```

## Parallel Example: User Story 2

```bash
Task: "T050 RecordMovementTest" ; Task: "T051 ConcurrentMovementsTest" ; Task: "T053 movement-dialog.test.tsx" ; Task: "T054 E2E bloco US2"
Task: "T055 RecordMovementRequest" ; Task: "T059 movimentações de exemplo no LocalDevelopmentSeeder"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1 (Setup) e Phase 2 (Foundational), com a ADR-029 e a emenda da Constituição.
2. Phase 3 (US1): cadastro e lista com acesso restrito.
3. **PARE e valide** em homologação com o roteiro 1, 2, 8 e 10 do `quickstart.md`.

### Incremental Delivery

1. US1 → US2 → US3: as três P1 juntas são o mínimo para ir à produção (cadastro, movimentação e histórico de quem fez).
2. US4: separa quem consulta de quem gerencia.
3. US5: aviso de reposição.
4. US6: movimentações do período e inventário anual.

Cada história é validada antes da próxima, e a suíte inteira roda a cada PR, para nada quebrar o que já existe no painel.

### Quem implementa

Uma pessoa com um agente de código. O `/speckit.implement` pode executar fase a fase; o responsável revisa cada PR.

---

## Notes

- `[P]` = arquivos diferentes, sem dependência pendente. `[USn]` liga a tarefa à história da spec.
- Commit por tarefa ou grupo lógico (Conventional Commits). Deploy em produção só de segunda a quarta, das 9h às 18h.
- Toda divergência com o `architecture.md` vira ADR nova (ADR-030 em diante), no mesmo PR.
- **IDs estáveis**: tarefa acrescentada depois recebe o próximo número livre (T106 em diante); nenhuma é renumerada.
- **Context7**: toda tarefa que escreve código com uma biblioteca da stack consulta a documentação antes (T001 cobre a primeira leitura; repita quando a tarefa usar uma API nova).
- **Sem board no canvas** (research R-09): as telas seguem os padrões do painel e a skill `web-design-guidelines`; a divergência fica registrada no resumo das tarefas de tela.
- **TestSprite por fase** (T024, T049, T061, T069, T077, T086, T097, T104), conforme `CLAUDE.md` → TestSprite:
  - roda depois de todo o resto da fase e de Pest/Pint/PHPStan ou typecheck/lint/test/build passarem: `testsprite_bootstrap`, plano de frontend e/ou de backend, `testsprite_generate_code_and_execute` e conferência em `testsprite_open_test_result_dashboard`;
  - o último passo devolve um comando para rodar na raiz com `API_KEY` no ambiente; ao ver "Test execution completed", encerrar **só esse processo** (não o MCP);
  - app local no ar (Vite 5173 ou Apache 8080), dados fictícios do `LocalDevelopmentSeeder`, `testIds` limitados aos casos da fase (cerca de 0,3 crédito por caso);
  - antes, conferir o saldo com `testsprite_check_account_info`; sem crédito, parar e avisar;
  - a Fase 1 não tem comportamento testável e fecha junto com a Fase 2 (T024);
  - o *Checkpoint* só fecha com o TestSprite passando; se falhar, corrigir e rodar de novo, ou relatar no PR.
- **Total**: 113 tarefas. Setup 4 · Foundational 20 · US1 25 · US2 12 · US3 8 · US4 8 · US5 9 · US6 11 · Polish 8 · US7 8.
