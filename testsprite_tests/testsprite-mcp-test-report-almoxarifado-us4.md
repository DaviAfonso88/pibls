# TestSprite — Almoxarifado, consulta sem alteração (spec 002, T077)

## 1️⃣ Document Metadata
- **Projeto:** pibls · **Data:** 2026-11-30 · **Alvo:** app local (build do frontend servido pelo Apache + PHP 8.4 + MySQL 8.0, Docker) em `http://localhost:8080`, dados fictícios do `LocalDevelopmentSeeder`
- **Tarefa:** T077 (fecha a Fase 6 da spec 002)
- **Planos:** `testsprite_frontend_test_plan.json` (2 casos) e `testsprite_backend_test_plan.json` (2 casos), todos executados
- **Senhas:** durante a execução os usuários de teste usaram uma senha descartável; os hashes originais foram restaurados e conferidos depois.

## 2️⃣ Requirement Validation Summary

### Telas do almoxarifado (frontend)

| Caso | Requisito | Resultado |
|---|---|---|
| TC001 | Quem só consulta vê lista, item e histórico, sem nenhuma ação de escrita (FR-004) | ✅ |
| TC002 | O formulário de novo item é recusado pelo endereço (BR-076) | ✅ |

### API do almoxarifado (backend)

| Caso | Requisito | Resultado |
|---|---|---|
| TC001 | Só com `estoque.read`, lista, item e histórico respondem 200 | ✅ |
| TC002 | Toda escrita responde 403 `FORBIDDEN` e o saldo não muda (BR-076) | ✅ (2ª execução) |

## 3️⃣ Coverage & Matching Metrics
- **4 de 4 aprovados** na versão final (3 de primeira, 1 na repetição).

## 4️⃣ Key Gaps / Risks
- **Backend TC002, 1ª execução:** erro de Python no próprio teste gerado (`reversed()` sobre o cookie jar), antes de chegar às escritas. Instrução corrigida; a 2ª execução passou. Sem mudança no código do app.
- O diretório de usuários com o papel novo é coberto por Pest e Vitest.
