# TestSprite — Almoxarifado, relatório de consumo (spec 002, US7, T113)

## 1️⃣ Document Metadata
- **Projeto:** pibls · **Data:** 2026-12-01 · **Alvo:** app local descartável em `http://localhost:8081` (Apache + PHP 8.4 sem OPcache + MySQL 8.0, Docker), com banco recém-criado, dados fictícios e o build desta fase. O código rodou de uma cópia dentro do container, para as respostas não dependerem do disco do Windows.
- **Planos:** 3 casos de telas e 2 de API (os últimos de `testsprite_frontend_test_plan.json` e `testsprite_backend_test_plan.json`)

## 2️⃣ Requirement Validation Summary

| Caso executado | Requisito | Resultado |
|---|---|---|
| Tela TC001: o relatório soma as saídas do item e baixa o PDF | FR-026, FR-027, BR-101 | ✅ |
| Tela TC002: período sem saída mostra o relatório vazio, sem gerar arquivo; "Limpar filtros" | FR-026 | ✅ |
| Tela TC003: usuário sem permissão do estoque não abre o relatório | FR-001 | ✅ |
| API TC001: só as saídas somam; período vazio; mês inválido responde 422 | FR-026, BR-101 | ✅ |
| API TC002: planilha em pt-BR e 403 sem permissão | FR-027 | ✅ |

## 3️⃣ Coverage & Matching Metrics
- **5 de 5 aprovados**, na primeira execução.

## 4️⃣ Key Gaps / Risks
- Os planos das fases anteriores não foram reexecutados nesta fase; o Playwright do almoxarifado (8 de 8) cobre a regressão.
- Virada de mês no fuso de Brasília, auditoria e limite de exportação são cobertos pelo Pest.
- A execução é contra o app local; homologação continua pendente (T105).
