# TestSprite — Almoxarifado, aviso de reposição (spec 002, T086)

## 1️⃣ Document Metadata
- **Projeto:** pibls · **Data:** 2026-11-30 · **Alvo:** app local (build do frontend servido pelo Apache + PHP 8.4 + MySQL 8.0, Docker) em `http://localhost:8080`, dados fictícios do `LocalDevelopmentSeeder`
- **Tarefa:** T086 (fecha a Fase 7 da spec 002)
- **Planos:** `testsprite_frontend_test_plan.json` (2 casos) e `testsprite_backend_test_plan.json` (2 casos), todos executados
- **Senhas:** durante a execução os usuários de teste usaram uma senha descartável; os hashes originais foram restaurados e conferidos depois.

## 2️⃣ Requirement Validation Summary

### Telas (frontend)

| Caso | Requisito | Resultado |
|---|---|---|
| TC001 | A saída até o mínimo mostra o selo "Repor" no item (BR-099) | ✅ |
| TC002 | O cartão do início leva à lista filtrada; desmarcar tira o filtro do endereço (FR-022) | ✅ |

### API (backend)

| Caso | Requisito | Resultado |
|---|---|---|
| TC001 | `needs_restock`, o filtro `below_minimum` e o resumo acompanham saídas e entradas (BR-099) | ✅ |
| TC002 | Sem permissão do estoque, resumo e lista respondem 403 (BR-076) | ✅ |

## 3️⃣ Coverage & Matching Metrics
- **4 de 4 aprovados** de primeira.

## 4️⃣ Key Gaps / Risks
- "Nada com zero itens" e o singular/plural do cartão são cobertos por Vitest.
- Se a consulta do resumo falhar, o cartão simplesmente não aparece; o selo na lista continua valendo.
- Os itens criados pelos testes ficam no banco local (não há exclusão); são fictícios.
