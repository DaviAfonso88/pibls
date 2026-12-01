# Implementation Plan: Controle de estoque do almoxarifado

**Branch**: `002-controle-estoque-almoxarifado` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/002-controle-estoque-almoxarifado/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

> **Regra deste plano**: ele **segue** o `architecture.md` e os padrões já implementados na spec 001. Onde a feature muda a arquitetura (módulo novo, catálogo de permissões, papel novo, tabelas novas), a mudança entra pela **ADR-029**, no mesmo PR que atualiza o `architecture.md` e a Constituição (Princípio I e Governance).

## Summary

Uma área nova no painel, **Almoxarifado**, para cadastrar os materiais e o patrimônio da igreja e controlar a quantidade por **entradas, saídas e ajustes de contagem**, com o histórico de quem cadastrou, alterou e movimentou cada item. Um papel de referência novo, `ALMOXARIFADO`, recebe as duas permissões novas: `estoque.read` (consultar) e `estoque.write` (gerenciar).

**Abordagem técnica** (detalhes em [research.md](./research.md)):

- **Backend**: módulo novo `Inventory` no monolito Laravel (Controller → Form Request → Action → Model/Policy), dependendo só de `Access` e `Platform` (R-01).
- **Dados**: duas tabelas, `inventory_items` (com o saldo gravado e `version`) e `inventory_history` (livro único, só de inclusão, para movimentações e alterações) (R-03, R-05).
- **Saldo nunca negativo**: transação com a linha do item travada (`lockForUpdate`), o mesmo padrão da garantia de vagas (R-04).
- **Permissões**: duas chaves e um papel por migration idempotente + `initial_content.php`, como na ADR-028; a aplicação continua sem escrever nessas tabelas (BR-077) (R-02).
- **Frontend**: `features/inventory` e cinco telas lazy dentro da rota única do painel (ADR-019); nada no JS público (R-09).
- **Exportação**: CSV no servidor, no formato já usado para inscritos, com a escrita de linha extraída para `Shared` (R-08).
- Sem e-mail, sem snapshot público, sem dependência nova (R-11).

## Technical Context

**Language/Version**: PHP 8.4 (backend); TypeScript 5.9 strict (frontend); Node.js 24 LTS só no CI e local
**Primary Dependencies**: Laravel 13, Sanctum 4; React 19, React Router 7 (framework mode), TanStack Query 5, React Hook Form 7 + Zod 4, Tailwind CSS 4 + shadcn/ui (Base UI), lucide-react. **Nenhuma dependência nova.**
**Storage**: MySQL 5.7.8+ e 8.0 (InnoDB, utf8mb4, UTC). Tabelas novas `inventory_items`, `inventory_history`; linhas novas em `permissions` e `role_templates`
**Testing**: Pest (unit, feature com MySQL real, arch), Vitest + Testing Library + MSW, Playwright + axe; TestSprite no fim de cada fase
**Target Platform**: HostGator compartilhada (Apache + PHP 8.4 sem OPcache); painel em navegadores atuais, de 360 px (celular no almoxarifado) a 1280 px
**Project Type**: web application (monorepo frontend + backend), feature incremental sobre a spec 001
**Performance Goals**: lista, busca e filtros em ≤ 1 s com 2.000 itens e 50.000 ocorrências (SC-006); dentro dos p95 do projeto (leitura ≤ 800 ms, escrita ≤ 1,5 s)
**Constraints**: sem Node.js/SSH/OPcache no servidor; custo zero; MySQL 5.7 sem CTE/window/índice funcional; migrations *expand/contract*; JS público ≤ 160 KB (ADR-023) inalterado; pt-BR e `America/Sao_Paulo`
**Scale/Scope**: até ~2.000 itens; 1 a 3 operadores; 9 rotas de API novas, 5 telas novas do painel; 16 permissões (2 novas); 8 papéis de referência (1 novo); 2 tabelas novas

Nenhum item ficou como NEEDS CLARIFICATION. As escolhas de produto com mais de uma leitura viraram premissas no spec (Assumptions) e as de desenho estão em `research.md`.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princípio | Como o plano cumpre | Status |
|---|---|---|
| I. Documentos-fonte e hierarquia | Módulo, permissões, papel, tabelas e BRs novos entram por **ADR-029** + `architecture.md` no mesmo PR (tarefas da Fase 2). Nenhuma TBD é tratada como resolvida; a feature não depende de TBD aberta | ✅ (com a ADR no mesmo PR) |
| II. Hospedagem e custo zero | Só HTTP; sem cron, fila, e-mail ou serviço externo novo; CSV gerado na requisição por *streaming* | ✅ |
| III. Monolito modular | Módulo `Inventory` com Controller → Form Request → Action; `MODULE_DEPENDENCIES` ganha `Inventory => [Access, Platform]`; `features/inventory` sob `import/no-restricted-paths`. **A Constituição lista os 6 módulos pelo nome**: emenda MINOR 1.0.1 → 1.1.0 acrescenta `Inventory` (ver Complexity Tracking). BR-077 mantida: só migration escreve em `permissions`/`role_templates`; o teste de arquitetura continua cobrindo `app/` | ✅ (com a emenda) |
| IV. Privacidade e segurança | Autorização no servidor por `permission_key` em toda rota (Policy + `can:`), matriz papel × rota; CSRF em toda escrita; sem dado pessoal do público; observação fora de log, Sentry e auditoria; CSV com proteção contra *injection*; sem `shared/drafts` | ✅ |
| V. Testes e portões | BR-090 a BR-100 com o id no nome do teste; rotas novas na `admin-routes.php` (matriz com 8 papéis); teste de concorrência de saídas (BR-093); Vitest ≥ 70% em `features/inventory`; Pest ≥ 80% em Actions/Policies/Enums do módulo; Playwright + axe; TestSprite no fim de cada fase | ✅ |
| VI. Acessível, mobile-first, pt-BR, UI | Só Tailwind 4 + `~/shared/ui`, tokens semânticos; cartões abaixo de `md`; axe sem *serious/critical*; textos pt-BR em `messages.ts`; datas em `America/Sao_Paulo`. Sem board no canvas: segue os padrões das telas existentes e a skill `web-design-guidelines` (R-09) | ✅ |
| VII. Simplicidade e operação | Nenhuma dependência nova; duas tabelas; listas fixas; sem estorno, empréstimo ou valores; runbook de provisionamento e manual do painel atualizados | ✅ |

**Resultado**: passa, condicionado à ADR-029 e à emenda da Constituição no mesmo PR (Fase 2 de `tasks.md`).

**Re-check após a Fase 1** (data-model, contracts, quickstart): ✅ sem mudança. O schema usa só recursos do MySQL 5.7; os contratos seguem API Standards (envelope, 409 com código específico, 404 para item inexistente); as telas usam só componentes de `~/shared/ui`.

## Project Structure

### Documentation (this feature)

```text
specs/002-controle-estoque-almoxarifado/
├── plan.md                 # Este arquivo (/speckit.plan)
├── research.md             # Fase 0: decisões R-01 a R-11
├── data-model.md           # Fase 1: tabelas, enums, BR-090 a BR-100, transições
├── quickstart.md           # Fase 1: ambiente, roteiro de validação, portões, provisionamento
├── contracts/
│   ├── openapi.yaml        # Fase 1: 9 rotas /api/admin/inventory/*
│   └── admin-screens.md    # Fase 1: rotas do painel, estados, textos, acessibilidade
├── checklists/
│   └── requirements.md     # Qualidade da spec (/speckit.specify)
└── tasks.md                # Fase 2 (/speckit.tasks)
```

### Source Code (repository root)

```text
backend/
├── app/Modules/Inventory/                         # NOVO
│   ├── InventoryServiceProvider.php               # registra a Policy
│   ├── routes.php                                 # /api/admin/inventory/* (carregado por routes/api.php)
│   ├── Enums/{InventoryCategory,InventoryUnit,InventoryItemKind,ConservationState,InventoryHistoryKind}.php
│   ├── Models/{InventoryItem,InventoryHistoryEntry}.php
│   ├── Policies/InventoryItemPolicy.php           # view = estoque.read|write; manage = estoque.write
│   ├── Actions/{CreateInventoryItem,UpdateInventoryItem,DeactivateInventoryItem,ReactivateInventoryItem,
│   │            RecordMovement,ListInventoryItems,ListItemHistory,ListMovements,InventorySummary}.php
│   ├── Support/{ItemChanges,InventoryItemsExport}.php
│   └── Http/{Controllers,Requests,Resources}/
├── app/Modules/Access/Authorization/PermissionKey.php   # + EstoqueRead, EstoqueWrite
├── app/Modules/Platform/Audit/AuditAction.php           # + inventory_item.*, inventory.exported
├── app/Modules/Events/Export/RegistrationsExport.php    # passa a usar Shared\Support\CsvLine
├── app/Shared/Support/{CsvLine,TextNormalizer}.php      # NOVOS (extraídos, sem mudar comportamento)
├── bootstrap/providers.php                              # + InventoryServiceProvider
├── routes/api.php                                       # + 'Inventory' na lista explícita de módulos
├── database/migrations/2026_12_01_1000{00,10,20}_*.php  # permissões/papel, inventory_items, inventory_history
├── database/data/initial_content.php                    # + chaves e papel (bancos novos)
├── database/factories/{InventoryItemFactory,InventoryHistoryEntryFactory}.php
├── database/seeders/LocalDevelopmentSeeder.php          # + usuários almoxarifado/consulta e itens de exemplo
└── tests/
    ├── Arch/ArchitectureTest.php                        # + Inventory nas regras de dependência e BR-098
    ├── Feature/Access/{admin-routes.php,UserDirectoryTest.php}  # + rotas e papel novo
    ├── Feature/Inventory/*.php                          # NOVO
    ├── Unit/Inventory/*.php                             # NOVO (enums, ItemChanges)
    ├── Pest.php                                         # ROLE_CODES + ALMOXARIFADO
    └── Support/inventory-withdraw.php                   # NOVO: saída em processo paralelo (BR-093)

frontend/app/
├── features/inventory/                                  # NOVO
│   ├── api.ts            # queries/mutations TanStack (chaves ['inventory', …])
│   ├── schemas.ts        # Zod do item e da movimentação
│   ├── labels.ts         # rótulos pt-BR dos enums, unidade no singular/plural
│   ├── messages.ts       # textos e mensagens das BRs
│   ├── components/{item-list,item-form,item-detail,item-history,movement-dialog,movements-list,restock-badge}.tsx
│   └── __tests__/
├── features/access/permissions.ts                       # + chaves, SEE_INVENTORY, rótulo do papel, áreas
├── features/access/components/admin-nav.tsx             # + item "Almoxarifado" no grupo "Igreja"
├── routes/admin/{almoxarifado,almoxarifado-item,almoxarifado-form,almoxarifado-movimentacoes}.tsx  # NOVOS
├── routes/admin/app.tsx                                 # + 5 rotas lazy
├── routes/admin/{inicio,inicio-summary}.tsx             # + atalho e cartão de reposição
└── shared/api-types.ts                                  # regenerado de docs/openapi.json

e2e/specs/inventory.spec.ts                              # NOVO (fluxo + axe)
docs/
├── adr/0029-almoxarifado-modulo-inventory.md            # NOVO
├── architecture.md                                      # CAP-21, matriz 16×8, Domain Model, schema, BRs, rotas, AuditAction
├── runbooks/provisionar-usuario.md                      # + papel ALMOXARIFADO e consulta avulsa
├── manual-do-painel/almoxarifado.md                     # NOVO (guia do voluntário)
└── openapi.json                                         # regenerado (Scramble)
.specify/memory/constitution.md                          # emenda 1.1.0: módulo Inventory
CLAUDE.md                                                # estrutura dos módulos
```

**Structure Decision**: web application em monorepo, exatamente como na spec 001, com um módulo de backend e uma feature de frontend novos. As duas extrações para `app/Shared/Support` (CSV e normalização de texto) evitam que `Inventory` dependa de `Events` ou duplique regra; `Shared` continua sem depender de módulos.

## Mapa história → camadas → fases

| História (spec) | Backend | Frontend | Fase em `tasks.md` |
|---|---|---|---|
| Fundação (ADR, permissões, tabelas, módulo, Policy) | Inventory, Access, Platform | `permissions.ts` | 1–2 |
| H1 — Cadastro e lista (P1) 🎯 MVP | Create/Update/Deactivate/Reactivate, ListInventoryItems | lista, formulário, detalhe (dados), menu, atalho | 3 |
| H2 — Entradas, saídas, ajustes (P1) | RecordMovement (+ concorrência) | diálogo de movimentação | 4 |
| H3 — Histórico e autoria (P1) | ListItemHistory, ItemChanges | histórico no detalhe | 5 |
| H4 — Consulta sem edição (P2) | Policy (já da Fase 2) + testes | botões condicionados, diretório | 6 |
| H5 — Abaixo do mínimo (P2) | filtro `below_minimum`, InventorySummary | selo "Repor", cartão no início | 7 |
| H6 — Movimentações e exportação (P3) | ListMovements, InventoryItemsExport | tela de movimentações, botão exportar | 8 |
| Polimento, documentação, homologação | — | — | 9 |

## Pontos de integração e decisões de detalhe

1. **Autorização**: `InventoryItemPolicy::view` aceita `estoque.read` ou `estoque.write`; `manage` exige `estoque.write`. Rotas de leitura com `can:view,…InventoryItem` e de escrita com `can:estoque.write` (o `can:` vem antes da leitura do corpo, BR-076). Item inexistente → 404 pelo *route model binding*.
2. **Matriz papel × rota**: cada rota nova entra em `tests/Feature/Access/admin-routes.php` com `permissions` = `['estoque.read','estoque.write']` (leitura) ou `['estoque.write']` (escrita); `ROLE_CODES` em `tests/Pest.php` ganha `ALMOXARIFADO`. O teste de completude falha se faltar alguma.
3. **Ocorrências e auditoria numa transação**: cada Action de escrita grava item, linha de `inventory_history` e `audit_logs` (quando couber, R-07) dentro do mesmo `DB::transaction`.
4. **`changes` da ALTERACAO**: `Support/ItemChanges` compara antes/depois dos campos editáveis e devolve `{campo: {before, after}}` só com os que mudaram; os valores de enum vão crus e a tela traduz (`labels.ts`). Na auditoria, `name` vira `label` (PiiScrubber).
5. **Cache do frontend** (TanStack Query, sem atualização otimista, como o resto do painel): uma movimentação invalida `['inventory','item',id]`, `['inventory','history',id]`, `['inventory','items']`, `['inventory','movements']` e `['inventory','summary']`.
6. **Filtros na URL**: nomes em pt-BR na barra (`busca`, `categoria`, `tipo`, `local`, `situacao`, `abaixo_do_minimo`, `pagina`), traduzidos para os parâmetros da API (`q`, `category`…) em `features/inventory/api.ts`.
7. **OpenAPI e tipos**: depois das rotas, `scramble:export` → `docs/openapi.json` → `npm run api:types`; o CI falha se qualquer um dos dois ficar diferente.
8. **Deploy**: migration só *expand* (tabelas e linhas novas); o rollback de código para a release anterior funciona com o schema novo. Sem feature flag: a área só aparece para quem receber a permissão.

## Riscos

| Risco | Efeito no plano |
|---|---|
| A emenda da Constituição ou a ADR-029 não ser aprovada | Fase 2 bloqueia o resto; alternativa registrada em R-01 (dentro de outro módulo) seria pior para as fronteiras |
| Extração de `CsvLine` mudar a exportação de inscritos | Os testes atuais de `RegistrationsExport` rodam antes e depois da extração, sem alteração |
| Voluntário usar a observação para dado pessoal | Orientação fixa no diálogo; observação fora de log/Sentry/auditoria; manual do painel reforça |
| Créditos do TestSprite (plano Free) não cobrirem uma tarefa por fase | Verificar saldo antes (`testsprite_check_account_info`); sem crédito, parar e avisar (CLAUDE.md) |

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Sétimo módulo (`Inventory`) além dos 6 listados no Princípio III | O almoxarifado é um domínio sem relação com conteúdo, contatos, eventos ou ministérios; colocá-lo num deles quebraria as fronteiras que o `arch()` verifica | *Dentro de `Content`*: misturaria dado interno com conteúdo que gera snapshots públicos. *Dentro de `Platform`*: Platform não pode depender de `Access`. Resolve-se com emenda MINOR (1.1.0) + ADR-029, não com exceção permanente |
