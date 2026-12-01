# TestSprite — Almoxarifado, cadastro e organização dos itens (spec 002, T049)

## 1️⃣ Document Metadata
- **Projeto:** pibls · **Data:** 2026-11-30 · **Alvo:** app local (build do frontend servido pelo Apache + PHP 8.4 + MySQL 8.0, Docker) em `http://localhost:8080`, dados fictícios do `LocalDevelopmentSeeder`
- **Tarefa:** T049 (fecha a Fase 3 da spec 002)
- **Planos:** `testsprite_frontend_test_plan.json` (5 casos) e `testsprite_backend_test_plan.json` (3 casos), todos executados
- **Senhas:** durante a execução os 2 usuários usaram uma senha descartável (a real não foi enviada ao TestSprite); os hashes originais foram restaurados e conferidos depois.

## 2️⃣ Requirement Validation Summary

### Telas do almoxarifado (frontend)

| Caso | Requisito | Resultado |
|---|---|---|
| TC001 | Quem gerencia o estoque cadastra um item pelo menu e vê a quantidade e quem cadastrou | ✅ |
| TC002 | Nome repetido é recusado sem diferenciar maiúsculas e acentos (BR-090) | ✅ |
| TC003 | A lista busca sem acento e filtra por categoria | ✅ (2ª execução) |
| TC004 | Item com saldo zero é desativado com confirmação e aparece em "Inativos" (BR-096) | ✅ |
| TC005 | Quem não tem permissão não vê o menu e é barrado pelo endereço (BR-076) | ✅ |

### API do almoxarifado (backend)

| Caso | Requisito | Resultado |
|---|---|---|
| TC001 | Cadastro responde 201 e o item é achado buscando sem acento | ✅ (2ª execução) |
| TC002 | `DUPLICATE_ITEM_NAME` e `ITEM_HAS_STOCK` (409); com saldo zero, desativa | ✅ |
| TC003 | Sem permissão, leitura e escrita respondem 403 | ✅ |

## 3️⃣ Coverage & Matching Metrics
- **8 de 8 aprovados** na versão final (6 de primeira, 2 na repetição).

## 4️⃣ Key Gaps / Risks
- **Frontend TC003, 1ª execução:** falhou porque o agente esvaziou o campo de busca sem disparar o evento de digitação; o servidor nunca recebeu o pedido sem a busca. Reproduzido à parte com Playwright (digitação real): o filtro novo sai sem a busca antiga. Virou teste de regressão no Vitest (`item-list.test.tsx`) e a 2ª execução, com a limpeza pelo teclado, passou.
- **Backend TC001, 1ª execução:** o teste gerado tentou apagar o item no fim e recebeu 405, que é o comportamento certo (item nunca é excluído, BR-098). Repetido sem a limpeza.
- Os itens criados pelos testes ficam no banco local (não há exclusão); são fictícios e têm nomes com prefixo `TS`.
- Entradas, saídas, histórico, consulta sem escrita e reposição são das próximas fases.
