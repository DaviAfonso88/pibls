# TestSprite — Almoxarifado, movimentações e exportação (spec 002, T097)

## 1️⃣ Document Metadata
- **Projeto:** pibls · **Data:** 2026-11-30 · **Alvo:** app local (build do frontend servido pelo Apache + PHP 8.4 + MySQL 8.0, Docker) em `http://localhost:8080`, dados fictícios do `LocalDevelopmentSeeder`
- **Tarefa:** T097 (TestSprite da Fase 8 da spec 002)
- **Planos:** `testsprite_frontend_test_plan.json` (2 casos) e `testsprite_backend_test_plan.json` (2 casos), todos executados
- **Senhas:** durante a execução os usuários de teste usaram uma senha descartável; os hashes originais foram restaurados e conferidos depois.

## 2️⃣ Requirement Validation Summary

### Telas (frontend)

| Caso | Requisito | Resultado |
|---|---|---|
| TC001 | A lista de movimentações é filtrada por item e por tipo (FR-023) | ✅ |
| TC002 | Quem só consulta exporta a lista de itens (FR-024) | ✅ |

### API (backend)

| Caso | Requisito | Resultado |
|---|---|---|
| TC001 | Movimentações listadas e filtradas; período invertido responde 422 | ✅ |
| TC002 | CSV com BOM, `;` e cabeçalho em pt-BR; sem permissão, 403 (FR-024, BR-076) | ✅ (2ª execução) |

## 3️⃣ Coverage & Matching Metrics
- **4 de 4 aprovados** na versão final (3 de primeira, 1 na repetição).

## 4️⃣ Key Gaps / Risks
- **Backend TC002, 1ª execução:** expressão regular errada no próprio teste gerado; a resposta do servidor (`attachment; filename="almoxarifado-20261130.csv"`) estava correta. Texto do plano ajustado; sem mudança no código do app.
- Roteiro 13 do `quickstart.md` conferido à parte (fora do TestSprite): a planilha baixada abriu no Excel 16 em pt-BR com 10 colunas, acentos corretos e nome `almoxarifado-AAAAMMDD.csv`.
- Auditoria da exportação e limite de 10 por 10 minutos são cobertos por Pest.
