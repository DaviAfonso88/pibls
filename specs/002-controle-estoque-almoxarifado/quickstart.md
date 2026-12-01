# Quickstart: Controle de estoque do almoxarifado

**Feature**: `002-controle-estoque-almoxarifado` | **Date**: 2026-11-30

> Ambiente local da spec 001 (`specs/001-novo-portal-pibls/quickstart.md`): Docker Compose com Apache + PHP 8.4 sem OPcache, MySQL 8.0 e Mailpit. Esta página só acrescenta o que muda com o almoxarifado. Dados fictícios, nunca de produção.

## 1. Subir e migrar

```bash
docker compose up -d
docker compose exec app php artisan migrate            # cria inventory_items, inventory_history e as linhas de permissão/papel
docker compose exec app php artisan db:seed --class=LocalDevelopmentSeeder
```

- O seeder local ganha os usuários `almoxarifado@pibls.test` e `almoxarifado2@pibls.test` (papel `ALMOXARIFADO`, senha de `TEST_USERS_PASSWORD`; o segundo serve ao roteiro 6) e um usuário só de consulta, `consulta-estoque@pibls.test` (só `estoque.read`), além de uns 15 itens de exemplo (papel A4, copo plástico, detergente, cadeira, sofá…) com algumas movimentações.
- Conferir o catálogo: `SELECT * FROM permissions WHERE `key` LIKE 'estoque.%';` → 2 linhas; `SELECT * FROM role_templates WHERE role_code = 'ALMOXARIFADO';` → 2 linhas.

## 2. Frontend

```bash
cd frontend && npm run dev          # Vite em 5173, com proxy para a API em 8080
```

Entrar em `http://localhost:5173/admin/entrar` com `almoxarifado@pibls.test`.

## 3. Roteiro de validação ponta a ponta (uma vez por história)

| # | História | Passos | Resultado esperado |
|---|---|---|---|
| 1 | H1 | Menu → Almoxarifado → "Novo item": "Copo plástico 200 ml", Descartáveis, Consumo, Pacote, quantidade 30, mínimo 10 | Item na lista com 30 pacotes; histórico com "Cadastrou o item" e "Saldo inicial +30" |
| 2 | H1 | Cadastrar "copo plastico 200 ML" | "Já existe um item com este nome." |
| 3 | H2 | No item, "Saída" de 5 com "Culto de domingo" | Saldo 25; toast "Saída registrada. Saldo: 25 pacotes." |
| 4 | H2 | "Saída" de 100 | "Saldo insuficiente: há 25 em estoque." |
| 5 | H2 | "Ajuste de contagem" para 22 sem observação; depois com "Inventário" | Primeiro recusa ("Explique o motivo do ajuste."); depois saldo 22 e "−3" no histórico |
| 6 | H3 | Entrar com outro usuário de papel ALMOXARIFADO e mudar o local | Histórico mostra os dois autores; "Última alteração por" muda; nenhum botão de editar/apagar linha |
| 7 | H3 | Abrir a mesma edição em duas abas e salvar nas duas | A segunda recebe "Este item foi alterado por outra pessoa…" |
| 8 | H1 | Tentar desativar com saldo > 0; zerar com ajuste; desativar | Primeiro recusa; depois item some da lista padrão e aparece em "Inativos" |
| 9 | H4 | Entrar com `consulta-estoque@pibls.test` | Vê lista, itens e histórico, sem botões de escrita; um `POST` manual recebe 403 |
| 10 | H4 | Entrar com `pastoral@pibls.test` | Sem item de menu; `/admin/almoxarifado` mostra "Você não tem acesso a esta área" |
| 11 | H5 | Saídas até o copo chegar a 10 | Selo "Repor"; início do painel com "1 item precisa de reposição" |
| 12 | H6 | "Movimentações", filtrar por tipo Saída e pelo autor | Só as saídas daquele autor |
| 13 | H6 | "Exportar lista" e abrir no Excel em pt-BR | Acentos e colunas certos; nome `almoxarifado-AAAAMMDD.csv` |
| 14 | H7 | "Relatório de consumo": marcar o mês atual | Cada item usado, com o total igual à soma das saídas; entrada e ajuste não entram |
| 15 | H7 | "Baixar PDF" e "Exportar planilha" | Arquivos `consumo-almoxarifado-AAAA-MM` com os mesmos itens e totais |

## 4. Portões de qualidade (os do CLAUDE.md)

```bash
docker compose exec app php -d memory_limit=1G ./vendor/bin/pest      # unit, feature (MySQL real), arch
docker compose exec app ./vendor/bin/pest --filter=Inventory           # só a feature, durante o desenvolvimento
docker compose exec app ./vendor/bin/pint --test && docker compose exec app ./vendor/bin/phpstan analyse
docker compose exec app php artisan scramble:export --path=../docs/openapi.json   # contrato gerado
cd frontend && npm run api:types && npm run typecheck && npm run lint && npm run test && npm run build && npm run bundle:check
cd e2e && npx playwright test specs/inventory.spec.ts                  # E2E + axe do almoxarifado
```

- **Concorrência (SC-005)**: `docker compose exec app ./vendor/bin/pest --filter="BR-093"` roda 10 saídas simultâneas por processos paralelos (`tests/Support/inventory-withdraw.php`) e confere saldo final e soma do histórico.
- **TestSprite**: só nas tarefas de fim de fase (`tasks.md`), com o app no ar (Vite 5173 ou Apache 8080) e `testIds` limitados aos casos da fase.

## 5. Produção (depois do merge)

1. O deploy aplica a migration pelo `finalize.php` (expand: só tabelas e linhas novas; rollback de código é seguro).
2. O administrador técnico concede o papel no phpMyAdmin, pelo runbook `docs/runbooks/provisionar-usuario.md` (seção do papel `ALMOXARIFADO`):

   ```sql
   INSERT INTO user_permissions (user_id, role_code, permission_key)
   SELECT :user_id, role_code, permission_key FROM role_templates WHERE role_code = 'ALMOXARIFADO';
   ```

   Só consulta, para alguém que já tem outro papel (ex.: Pastoral), com o papel dela como rótulo de origem: `INSERT INTO user_permissions (user_id, role_code, permission_key) VALUES (:user_id, 'PASTORAL', 'estoque.read');`
3. A pessoa entra de novo (ou faz a próxima ação) e vê "Almoxarifado" no menu.
