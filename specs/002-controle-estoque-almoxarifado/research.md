# Research: Controle de estoque do almoxarifado

**Feature**: `002-controle-estoque-almoxarifado` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md)

> O Technical Context não ficou com nenhum NEEDS CLARIFICATION: a stack, a hospedagem e as convenções são as da spec 001 e do `architecture.md`. Esta pesquisa registra as **decisões de desenho** que a feature acrescenta, cada uma com a origem no código ou na arquitetura atual. As que mudam o `architecture.md` entram na **ADR-029** (R-01 a R-03).

## R-01 — Módulo novo `Inventory` no backend e `features/inventory` no frontend

- **Decision**: criar o bounded context **Inventory (Almoxarifado)** como sétimo módulo: `backend/app/Modules/Inventory` e `frontend/app/features/inventory`. Depende só de `Access` (autor das ocorrências, `User`) e `Platform` (auditoria). Nenhum módulo depende dele.
- **Rationale**: o estoque não tem relação de domínio com conteúdo, contatos, eventos ou ministérios. Um módulo próprio mantém as fronteiras que o Pest `arch()` verifica (`MODULE_DEPENDENCIES` em `tests/Arch/ArchitectureTest.php`) e a regra `features ↛ features` do ESLint.
- **Alternatives considered**:
  - *Dentro de `Content`*: Content é conteúdo editorial do site e configuração; misturaria um domínio interno, sem nada público, com o que gera snapshots.
  - *Dentro de `Platform`*: Platform é transversal e não pode depender de `Access` (precisa do autor).
- **Consequência de governança**: a Constituição (Princípio III) lista os módulos pelo nome. Acrescentar `Inventory` é emenda **MINOR** (1.0.1 → 1.1.0), no mesmo PR da ADR-029 e do `architecture.md` (Princípio I e Governance).

## R-02 — Duas permissões novas e o papel de referência `ALMOXARIFADO`

- **Decision**:
  - chaves `estoque.read` (consultar) e `estoque.write` (gerenciar); o catálogo passa de 14 para **16** chaves;
  - papel `ALMOXARIFADO` com as duas; os 7 papéis existentes não mudam;
  - `estoque.write` também libera a consulta (a Policy aceita uma ou outra para ler).
- **Como entra no banco** (mesmo caminho da ADR-028):
  - `database/data/initial_content.php` ganha as duas chaves e o papel (bancos novos);
  - a migration `2026_12_01_100000_add_inventory_permissions_and_role.php` faz `insertOrIgnore` em `permissions` e `role_templates` (bancos que já têm o seed), é idempotente e tem `down()`;
  - a aplicação continua sem escrever nessas tabelas (BR-077): só migration escreve, e o teste de arquitetura que procura escrita em `permissions`/`role_templates`/`user_permissions` continua valendo para `app/`;
  - quem recebe o papel é decidido pelo administrador técnico no phpMyAdmin (runbook `provisionar-usuario.md`).
- **Rationale**: chaves em português, como o glossário manda (`boletins.write`, `leads.read`). Separar leitura e escrita atende à História 4 sem papel extra: basta conceder `estoque.read` a quem só consulta.
- **Alternatives considered**:
  - *Uma chave só (`estoque.write`)*: não permite a consulta sem edição (História 4).
  - *Dar `estoque.read` à SECRETARIA ou à PASTORAL por padrão*: não foi pedido; amplia acesso sem decisão. Fica para o administrador técnico, por usuário.

## R-03 — Um livro de histórico único, só de inclusão (`inventory_history`)

- **Decision**: uma tabela `inventory_history` guarda **todas** as ocorrências de um item, com `kind`:
  - movimentações: `SALDO_INICIAL`, `ENTRADA`, `SAIDA`, `AJUSTE` (com `quantity_delta`, `balance_before`, `balance_after`, `note`);
  - ocorrências de cadastro: `CADASTRO`, `ALTERACAO`, `DESATIVACAO`, `REATIVACAO` (com `changes` em JSON: `{campo: {before, after}}`).
  - Toda linha tem `actor_user_id` e `created_at`. Nenhuma rota altera ou apaga linha (BR-098).
- **Rationale**:
  - o histórico do item (História 3) sai de **uma consulta** paginada por `item_id`, sem `UNION` entre tabelas;
  - a lista geral de movimentações (História 6) é a mesma tabela filtrada por `kind IN (movimentações)`;
  - o invariante "saldo = soma das movimentações" (FR-017) é um `SUM(quantity_delta)` por item;
  - o padrão já existe no projeto: `lead_activities` é o histórico só de inclusão dos contatos, com autor e data.
- **Alternatives considered**:
  - *Duas tabelas (`inventory_movements` e `inventory_item_changes`) + `UNION ALL` no histórico*: mais uma tabela e uma consulta paginada mais difícil, sem ganho para esta escala.
  - *Usar `audit_logs` como histórico de alterações*: `audit_logs` é expurgado em 24 meses (Data Privacy Strategy), e o histórico do estoque não expira (FR-020). A auditoria geral continua recebendo os eventos (R-07), mas não é a fonte da tela.

## R-04 — Saldo nunca negativo, mesmo com lançamentos simultâneos

- **Decision**: a Action de movimentação abre uma transação, relê o item com `SELECT … FOR UPDATE` (`lockForUpdate()`), valida contra o saldo travado, grava a linha em `inventory_history` e atualiza `inventory_items.quantity` e `last_movement_at`. Coluna `quantity INT UNSIGNED` como segunda barreira (o MySQL em modo estrito recusa valor negativo).
- **Rationale**: é exatamente o padrão da garantia de vagas (BR-021: `RegisterForEvent` trava a linha do evento) e de `UpdateLead`. Com 1 a 3 pessoas lançando, o bloqueio por linha não gera espera perceptível.
- **Teste**: saídas simultâneas por processos paralelos, como `tests/Support/register-for-event.php` faz para as vagas (SC-005).
- **Alternatives considered**: *saldo calculado na hora por `SUM`*: simples, mas a lista de 2.000 itens com filtro "abaixo do mínimo" precisaria agregar todo o histórico a cada página; o saldo gravado + invariante testado é mais barato e igualmente seguro.

## R-05 — Edição concorrente dos dados do item por versão (`version`)

- **Decision**: `inventory_items.version INT UNSIGNED` começa em 1 e sobe a cada alteração de dados, desativação ou reativação (movimentação **não** muda a versão, porque não mexe nos dados editáveis). O `PATCH` envia a `version` lida; se for diferente da gravada (conferida sob `lockForUpdate`), responde **409 `EDIT_CONFLICT`** com a mensagem do FR-008.
- **Rationale**: `updated_at` tem precisão de segundo e muda também com movimentação, o que daria falso conflito. Um inteiro é exato e barato.
- **Alternatives considered**: *última gravação vence* (padrão atual do painel): o spec pede explicitamente que nada seja sobrescrito (edge case e FR-008). *Cabeçalhos `If-Match`/ETag*: mais cerimônia para o mesmo efeito; o projeto não usa ETag em nenhuma rota.

## R-06 — Nome único sem diferenciar maiúsculas e acentos

- **Decision**: coluna `name_normalized` (minúsculas, sem acentos, espaços colapsados) com índice único `uq_inventory_items_name`, calculada pela Action com a mesma normalização de `PersonName::normalized()` (extraída para `App\Shared\Support\TextNormalizer`, sem mudar o comportamento de `PersonName`). A busca `q` também compara contra `name_normalized`.
- **Rationale**: a collation `utf8mb4_unicode_ci` já ignora caixa e acento, mas depender dela é implícito e muda se alguém trocar a collation. `event_registrations` já segue esse padrão (`name_normalized` para a BR-022). O índice único resolve a corrida entre dois cadastros iguais.
- **Alternatives considered**: *só validação na aplicação*: dois cadastros simultâneos passariam.

## R-07 — Auditoria geral sem dado pessoal

- **Decision**: novos valores em `AuditAction`: `inventory_item.created`, `inventory_item.updated`, `inventory_item.deactivated`, `inventory_item.reactivated`, `inventory.exported`. Movimentações **não** vão para `audit_logs` (o livro do item já é o registro, como o `LeadActivity`). O nome do item vai em `changes` com a chave `label`, não `name`, porque o `PiiScrubber` trata `name` como nome de pessoa (mesmo cuidado de `UpdateMinistryGroup`). `note` e `notes` nunca vão para `audit_logs`.
- **Rationale**: FR-025 e Security → Audit logs. Mantém `audit_logs` enxuto e sem texto livre.

## R-08 — Exportação CSV no servidor, com o mesmo formato das inscrições

- **Decision**: `GET /api/admin/inventory/items/export.csv`, com os mesmos filtros da lista, gerado por *streaming* em UTF-8 com BOM e separador `;`, como `RegistrationsExport` (FR-061 da spec 001). A escrita de linha e a proteção contra *CSV injection* saem de `Events/Export/RegistrationsExport` para `App\Shared\Support\CsvLine` (Shared não depende de módulo), e as duas exportações passam a usá-la. Limite `throttle:admin-export`, auditoria `inventory.exported`.
- **Rationale**: reaproveita um formato já validado no Excel em pt-BR e evita copiar a regra de *CSV injection*. CSV no servidor não pesa no bundle.
- **Alternatives considered**: *gerar no navegador*: duplicaria a regra de escape no TypeScript; o PDF das inscrições foi para o navegador por memória (ADR-015), o que não se aplica a 2.000 linhas de texto.

## R-09 — Telas do painel sem board no canvas

- **Decision**: o canvas "Portal PIBLS — Páginas" não tem board do almoxarifado. As telas seguem os boards e componentes já usados: lista com filtros e cartões no celular (`AdminMinisterios`, `AdminBoletins`), detalhe com histórico (`AdminContato`), diálogo de confirmação (`confirm-dialog`) e `data-table`/`pagination` de `~/shared/ui`. Tokens do tema, sem hex solto. A skill `web-design-guidelines` é usada antes de codar e na revisão de cada tela (CLAUDE.md). A ausência de board é registrada no resumo da tarefa como divergência conhecida.
- **Rotas** (`routes/admin/app.tsx`, ADR-019): `/admin/almoxarifado`, `/admin/almoxarifado/novo`, `/admin/almoxarifado/:id`, `/admin/almoxarifado/:id/editar`, `/admin/almoxarifado/movimentacoes`. Menu: grupo "Igreja", item "Almoxarifado" (ícone `PackageIcon` do lucide), visível com `estoque.read` ou `estoque.write`.
- **Rationale**: o painel inteiro é uma rota lazy; a feature não toca o JS inicial público (orçamento de 160 KB, ADR-023).

## R-10 — Listas fixas, quantidades inteiras e limites

- **Decision**: enums em PHP (backed, valores em português maiúsculo) espelhados em constantes TypeScript com rótulos pt-BR:
  - `InventoryCategory`: `ESCRITORIO`, `DESCARTAVEIS`, `COPA_COZINHA`, `LIMPEZA_HIGIENE`, `MOBILIARIO`, `SOM_VIDEO_ELETRONICOS`, `DECORACAO_EVENTOS`, `FERRAMENTAS_MANUTENCAO`, `OUTROS`;
  - `InventoryUnit`: `UNIDADE`, `PACOTE`, `CAIXA`, `RESMA`, `ROLO`, `FRASCO`, `GALAO`, `FARDO`, `PAR`, `JOGO`, `KIT`;
  - `InventoryItemKind`: `CONSUMO`, `PATRIMONIO`;
  - `ConservationState`: `NOVO`, `BOM`, `REGULAR`, `RUIM` (só para `PATRIMONIO`);
  - `InventoryHistoryKind`: os 8 tipos do R-03.
  - Quantidades `INT UNSIGNED`, limite de aplicação 999.999 (saldo, mínimo e movimentação).
- **Rationale**: o spec pede listas fixas e quantidade inteira (Assumptions). Colunas `VARCHAR` com enum na aplicação seguem o padrão do schema atual (`category`, `status`), compatível com MySQL 5.7 (ADR-007).

## R-11 — Sem e-mail, sem snapshot, sem dado pessoal novo

- **Decision**: nada da feature passa pela fila de e-mail nem pelos snapshots públicos. Os únicos dados de pessoa são os usuários do painel (autor), já cobertos pelo inventário de dados (Usuários do painel). A observação é texto livre da equipe, com orientação na tela; não é logada, não vai ao Sentry nem à auditoria.
- **Rationale**: Constituição, Princípio IV; FR-013 e Assumptions do spec.

## Sugestões de versão (Context7)

Consulta feita em 2026-11-30 (T001). Nenhuma dependência nova (o ícone `PackageIcon` já faz parte do `lucide-react` instalado) e nenhuma versão alterada: mudança de versão da stack só com ADR.

| Biblioteca | Versão no projeto | O que foi conferido |
|---|---|---|
| Laravel | 13.38.0 (`composer.lock`) | `lockForUpdate` dentro de `DB::transaction`, `insertOrIgnore`, `response()->streamDownload`, `Rule::enum` e autorização por Policy passando o nome da classe. `Rule::prohibitedIf` não veio na consulta; a existência foi conferida em `vendor/laravel/framework/src/Illuminate/Validation/Rule.php` |
| TanStack Query | 5.104.5 | `useMutation` com `invalidateQueries` por prefixo de chave em `onSuccess` (devolver a Promise mantém `isPending` até recarregar) |
| React Router | 7.18.4 | `useSearchParams`; `setSearchParams` aceita `{ replace: true }` e a forma com função não enfileira chamadas no mesmo tick |
| React Hook Form + `@hookform/resolvers` | 7.90.0 / 5.9 | `zodResolver` com Zod 4; usar `useForm<z.input, unknown, z.output>` quando o schema transforma valores |
| Zod | 4.6.7 | mensagens pelo parâmetro `error` |

- **APIs a evitar**: no Zod 4, nas opções de um schema, preferir `{ error: … }` a `{ message: … }`. A documentação indexada do React Router é mais nova que a do projeto e marca a opção `viewTransition` como *deprecated*; esta feature não a usa.
- **Sugestão (não aplicada)**: o Context7 não tem a versão exata de Laravel, TanStack Query e React Router do projeto e serviu a mais recente. A documentação do React Router já aponta para uma linha 8: avaliar numa ADR própria, fora desta feature.
