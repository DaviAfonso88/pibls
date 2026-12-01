# TestSprite — Almoxarifado, execução final (spec 002, T104)

## 1️⃣ Document Metadata
- **Projeto:** pibls · **Data:** 2026-12-01 · **Alvo:** app local descartável em `http://localhost:8081` (Apache + PHP 8.4 sem OPcache + MySQL 8.0, Docker), com banco recém-criado (`migrate` + `LocalDevelopmentSeeder`), dados fictícios e o build do frontend desta fase. O código rodou de uma cópia dentro do container, para as respostas não dependerem do disco do Windows.
- **Tarefa:** T104, reexecução dos planos das T049, T061, T069, T077, T086 e T097
- **Planos:** `testsprite_frontend_test_plan.json` (17 casos) e `testsprite_backend_test_plan.json` (15 casos), todos executados, em dois lotes cada
- **Senhas:** só no banco descartável; o banco de desenvolvimento não foi tocado.

## 2️⃣ Requirement Validation Summary

### Telas (frontend)

| Caso | Fase | Requisito exercitado (título do caso) | Resultado |
|---|---|---|---|
| TC001 | T049 | Storeroom user registers a new item from the panel menu | ✅ |
| TC002 | T049 | A repeated item name is refused ignoring accents and case | ✅ |
| TC003 | T049 | The item list is searched without accents and filtered | ✅ |
| TC004 | T049 | An item with zero stock is deactivated and moves to the inactive filter | ✅ |
| TC005 | T049 | A user without storeroom permission is blocked | ✅ |
| TC006 | T061 | A stock entry raises the balance | ✅ |
| TC007 | T061 | A stock withdrawal with a note lowers the balance | ✅ |
| TC008 | T061 | A withdrawal above the balance is refused | ✅ |
| TC009 | T061 | A count adjustment requires a reason and sets the balance | ✅ |
| TC010 | T069 | The history shows both storeroom authors | ✅ |
| TC011 | T069 | A data change appears in the history with before and after | ✅ |
| TC012 | T077 | A read-only user browses the storeroom without write actions | ✅ |
| TC013 | T077 | A read-only user cannot open the new item form | ✅ |
| TC014 | T086 | A withdrawal down to the minimum shows the Repor badge | ✅ |
| TC015 | T086 | The home card leads to the filtered list | ✅ |
| TC016 | T097 | The movements list is filtered by item and type | ✅ |
| TC017 | T097 | A read-only user exports the item list | ✅ |

### API (backend)

| Caso | Fase | Requisito exercitado (título do caso) | Resultado |
|---|---|---|---|
| TC001 | T049 | storeroom user creates an item and finds it searching without accents | ✅ |
| TC002 | T049 | duplicate item name and deactivation with stock are refused | ✅ |
| TC003 | T049 | user without storeroom permission is forbidden | ✅ |
| TC004 | T061 | entry and withdrawal change the balance and record who did it | ✅ |
| TC005 | T061 | insufficient stock and adjustment rules | ✅ |
| TC006 | T061 | user without storeroom permission cannot move stock | ✅ |
| TC007 | T069 | history records two authors newest first | ✅ |
| TC008 | T069 | simultaneous edit is refused with EDIT_CONFLICT | ✅ |
| TC009 | T069 | history cannot be changed or deleted and is hidden without permission | ✅ |
| TC010 | T077 | read-only user can read the storeroom | ✅ |
| TC011 | T077 | read-only user is forbidden to write | ✅ |
| TC012 | T086 | needs_restock and the summary follow the movements | ✅ |
| TC013 | T086 | restock summary requires a storeroom permission | ✅ |
| TC014 | T097 | movements are listed and filtered | ✅ |
| TC015 | T097 | item export is a Portuguese Excel CSV and needs permission | ✅ |

## 3️⃣ Coverage & Matching Metrics
- **32 de 32 aprovados**, todos na primeira execução.

## 4️⃣ Key Gaps / Risks
- A execução é contra o app local; a validação em homologação continua pendente (T105).
- Concorrência (SC-005), auditoria, limite de exportação e volume (SC-006) são cobertos por Pest e k6, não pelo TestSprite.
