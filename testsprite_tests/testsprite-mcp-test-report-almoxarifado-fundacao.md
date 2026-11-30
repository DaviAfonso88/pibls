# TestSprite — Almoxarifado, fundação (spec 002, T024), backend

## 1️⃣ Document Metadata
- **Projeto:** pibls · **Data:** 2026-11-30 · **Alvo:** API local (Apache + PHP 8.4 + MySQL 8.0, Docker) em `http://localhost:8080`, dados fictícios do `LocalDevelopmentSeeder`
- **Tarefa:** T024 (fecha as Fases 1 e 2 da spec 002; a Fase 1 não tem comportamento testável)
- **Plano:** `testsprite_backend_test_plan.json`, 2 casos, os dois executados
- **Senhas:** durante a execução os 2 usuários usaram uma senha descartável (a real não foi enviada ao TestSprite); os hashes originais foram restaurados e conferidos depois.

## 2️⃣ Requirement Validation Summary

### Permissões do estoque no usuário da sessão (ADR-029)

| Caso | Requisito | Resultado |
|---|---|---|
| TC001 | `almoxarifado@pibls.test` entra e `GET /api/auth/me` traz o papel `ALMOXARIFADO`, `estoque.read` e `estoque.write` | ✅ |
| TC002 | `pastoral@pibls.test` entra e `GET /api/auth/me` não traz `estoque.read` nem `estoque.write` | ✅ |

## 3️⃣ Coverage & Matching Metrics
- **2 de 2 aprovados.**

## 4️⃣ Key Gaps / Risks
- A fundação não tem rota do estoque: a autorização por rota (403 por papel) entra com as tarefas de cada história.
- Fora do TestSprite e cobertos pelo Pest: migration das permissões, schema das duas tabelas, histórico só de inclusão (BR-098), enums, Policy, `TextNormalizer` e `CsvLine`.
