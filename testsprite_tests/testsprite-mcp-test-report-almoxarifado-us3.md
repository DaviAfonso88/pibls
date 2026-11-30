# TestSprite — Almoxarifado, histórico e autoria (spec 002, T069)

## 1️⃣ Document Metadata
- **Projeto:** pibls · **Data:** 2026-11-30 · **Alvo:** app local (build do frontend servido pelo Apache + PHP 8.4 + MySQL 8.0, Docker) em `http://localhost:8080`, dados fictícios do `LocalDevelopmentSeeder`
- **Tarefa:** T069 (fecha a Fase 5 da spec 002)
- **Planos:** `testsprite_frontend_test_plan.json` (2 casos) e `testsprite_backend_test_plan.json` (3 casos), todos executados
- **Senhas:** durante a execução os usuários de teste usaram uma senha descartável; os hashes originais foram restaurados e conferidos depois.

## 2️⃣ Requirement Validation Summary

### Telas do almoxarifado (frontend)

| Caso | Requisito | Resultado |
|---|---|---|
| TC001 | O histórico mostra os dois autores, sem botões de editar ou apagar (FR-019, BR-098) | ✅ |
| TC002 | A alteração de dados aparece com o antes e o depois (FR-018) | ✅ |

### API do almoxarifado (backend)

| Caso | Requisito | Resultado |
|---|---|---|
| TC001 | Histórico do mais recente ao mais antigo, com os dois autores, saldos e campos alterados | ✅ |
| TC002 | Edição com versão antiga responde 409 `EDIT_CONFLICT` e nada é sobrescrito (BR-097) | ✅ |
| TC003 | Item e ocorrência não se apagam; sem permissão, o histórico responde 403 (BR-076, BR-098) | ✅ |

## 3️⃣ Coverage & Matching Metrics
- **5 de 5 aprovados** de primeira.

## 4️⃣ Key Gaps / Risks
- A edição simultânea pela tela (duas pessoas ao mesmo tempo) é coberta pelo Playwright (`inventory.spec.ts`, bloco US3); no TestSprite ela foi conferida pela API.
- "Ver anteriores" (mais de 25 ocorrências) é coberto por Vitest e Pest.
- Os itens criados pelos testes ficam no banco local (não há exclusão); são fictícios.
