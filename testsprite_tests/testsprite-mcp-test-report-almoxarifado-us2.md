# TestSprite — Almoxarifado, entradas, saídas e ajustes (spec 002, T061)

## 1️⃣ Document Metadata
- **Projeto:** pibls · **Data:** 2026-11-30 · **Alvo:** app local (build do frontend servido pelo Apache + PHP 8.4 + MySQL 8.0, Docker) em `http://localhost:8080`, dados fictícios do `LocalDevelopmentSeeder`
- **Tarefa:** T061 (fecha a Fase 4 da spec 002)
- **Planos:** `testsprite_frontend_test_plan.json` (4 casos) e `testsprite_backend_test_plan.json` (3 casos), todos executados
- **Senhas:** durante a execução os usuários de teste usaram uma senha descartável; os hashes originais foram restaurados e conferidos depois.

## 2️⃣ Requirement Validation Summary

### Telas do almoxarifado (frontend)

| Caso | Requisito | Resultado |
|---|---|---|
| TC001 | A entrada soma ao saldo | ✅ |
| TC002 | A saída mostra o "Saldo depois", aceita observação e baixa o saldo | ✅ |
| TC003 | Saída maior que o saldo é recusada e o saldo não muda (BR-093) | ✅ |
| TC004 | O ajuste de contagem exige o motivo e passa o saldo para o contado (BR-094) | ✅ |

### API do almoxarifado (backend)

| Caso | Requisito | Resultado |
|---|---|---|
| TC001 | Entrada e saída respondem 201 com o saldo antes e depois e o autor; a versão do item não muda | ✅ (2ª execução) |
| TC002 | `INSUFFICIENT_STOCK` e `NOTHING_TO_ADJUST` (409), ajuste sem motivo (422), ajuste válido (201) | ✅ (2ª execução) |
| TC003 | Sem permissão, a movimentação responde 403 (BR-076) | ✅ (2ª execução) |

## 3️⃣ Coverage & Matching Metrics
- **7 de 7 aprovados** na versão final (4 de primeira, 3 na repetição).

## 4️⃣ Key Gaps / Risks
- **Backend, 1ª execução:** os três testes gerados cadastraram o item sem categoria, tipo e unidade (o plano não repetia o corpo completo) e receberam 422, que é o comportamento certo. Plano e instrução corrigidos; a 2ª execução passou. Sem mudança no código do app.
- Os itens criados pelos testes ficam no banco local (não há exclusão, BR-098); são fictícios, os das telas com prefixo `TS`.
- A concorrência (10 saídas simultâneas) é coberta pelo Pest (`ConcurrentMovementsTest`), não pelo TestSprite.
- Histórico, consulta sem escrita e reposição são das próximas fases.
