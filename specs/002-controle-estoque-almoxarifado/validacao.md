# Validação final: almoxarifado (spec 002, Fase 9)

**Data**: 2026-12-01 · **Ambiente**: Docker local (Apache + PHP 8.4 sem OPcache, MySQL 8.0, Mailpit), só dados fictícios. Texto para copiar no PR.

## Como o app foi servido

No disco do Windows montado no container, qualquer requisição leva de 2 a 7 s, mesmo as que não tocam no estoque. Para medir desempenho (T100) e rodar o Playwright completo, o roteiro e o TestSprite final (T103, T104), o código foi copiado para dentro de um container descartável (porta 8081, `optimize` e *classmap* autoritativo), com um banco próprio. O banco de desenvolvimento não foi usado.

## Desempenho: SC-006 (T100)

Dados: 2.015 itens (432 abaixo do mínimo) e 50.019 movimentações (`load/inventory-seed.php`). Carga: `load/inventory-list.js`, 100 requisições por minuto durante 2 min, imagem `grafana/k6`.

| Consulta | p95 (rodada 1) | p95 (rodada 2) | Limite |
|---|---|---|---|
| Lista paginada | 290 ms | 221 ms | 1 s |
| Busca por nome | 229 ms | 347 ms | 1 s |
| Filtros (categoria, tipo, local) | 222 ms | 229 ms | 1 s |
| Abaixo do mínimo | 333 ms | 223 ms | 1 s |

- **Atendido** nas duas rodadas, sem erro. As consultas ao banco levam de 2 a 15 ms.
- Na rodada 1, algumas respostas levaram 20 s (fora do p95). Não se repetiram na rodada 2 (máximo de 677 ms) e a causa não foi identificada.
- Com o código no disco do Windows, o p95 ficou em cerca de 5 s: efeito do ambiente, não das consultas.
- A medição em homologação (hospedagem real) continua pendente (T105).

## Acessibilidade (T101)

Telas: lista, novo item, detalhe, edição e movimentações, mais os diálogos de saída e de desativar, em 360 px, 640 × 400 (equivale a 1280 × 800 com zoom de 200%) e 1280 × 800. Conferência por script (Playwright + axe, medida dos alvos, ordem do teclado, foco, árvore de acessibilidade) e revisão com a skill `web-design-guidelines`.

**Não foi feito**: teste com um leitor de tela real (NVDA, VoiceOver) nem em aparelho físico. Só a árvore de acessibilidade foi conferida.

### Corrigido

| Achado | Correção |
|---|---|
| Nome sem espaços estourava a tela no detalhe e nos diálogos (524 px a mais em 360 px) | `wrap-anywhere` no título, no diálogo de movimentação e no `ConfirmDialog` |
| Nas tabelas, nomes longos criavam rolagem e cortavam "Quem registrou" em 1280 px | Colunas de texto quebram linha |
| Formulário vazio punha o foco em "Tipo", não no primeiro erro | O foco segue a ordem dos campos na tela |
| Selects de filtro sem `name` | `name` acrescentado |

### Conferido sem problema

Alvos de pelo menos 44 px; foco visível; diálogos levam o foco para dentro e o devolvem; erros ao lado dos campos; rótulos, legendas e títulos na árvore de acessibilidade; nenhuma violação grave ou crítica no axe.

### Em aberto (menores, em componentes de todo o painel)

- Entre 768 e 1024 px, a tabela de movimentações (7 colunas) rola na horizontal dentro do próprio quadro.
- Sair do formulário por um link do menu não pede confirmação; o aviso existe só ao fechar ou recarregar a aba (padrão do painel).
- axe (boa prática, não WCAG): o link "Ir para o conteúdo" fica fora de uma região.
- O total da paginação sai sem separador de milhar ("de 50022").

## Cobertura (T102)

| Parte | Linhas | Mínimo |
|---|---|---|
| Backend, total | 97,8% | 80% |
| Backend, `Modules/Inventory` (Actions, Policies, Enums) | 88,2% a 100% | 80% |
| Frontend, `features/inventory` | 98,1% | 70% |
| Frontend, total (`features/`, `shared/`) | 96,3% | 70% |

## Suíte completa (T103)

| Portão | Resultado |
|---|---|
| Pest completo | 2.279 passaram, 2 pulados |
| Pint, PHPStan | sem erros |
| `api:types:check`, typecheck, ESLint, Prettier | sem erros |
| Vitest | 974 de 974 com prazo de 60 s; no prazo padrão (15 s), `BR-031 para em 30 perguntas` (eventos) estoura nesta máquina |
| Build e `bundle:check` | dentro do orçamento (pior rota: 158,8 KB) |
| Roteiro 1 a 12 do `quickstart.md`, banco limpo | `inventory.spec.ts` 7 de 7: cenários automatizados equivalentes, com dados próprios do teste (não foi um passo a passo manual) |
| Roteiro 13 (Excel em pt-BR) | aberto no Excel 16: 10 colunas, acentos corretos |

A suíte completa revelou que um teste de e-mail passava dos 128 MB padrão do `queue:work` (que roda no processo do Pest) e processava só um job. Os testes agora dão mais memória ao worker; o código da aplicação não mudou.

### Playwright completo: falhas fora do almoxarifado

Tudo passou, exceto os casos abaixo. Nenhum passa por código do almoxarifado e os testes não foram alterados aqui (em `access.spec.ts` a spec 002 só acrescentou o papel novo). Não foram reexecutados na `main`.

| Arquivo | Falha | Motivo observado |
|---|---|---|
| `access.spec.ts` | menu de Secretaria, Oração e Pastoral (3) | O link traz o contador ("Contatos 77 novos") quando o banco tem contatos novos |
| `content.spec.ts` | "a Secretaria não tem acesso aos boletins" (1) | A ADR-028 deu boletins à Secretaria; o teste ficou antigo |
| `content.spec.ts` | BR-042, uma vez | Passou na repetição |
| `pix.spec.ts` | chave na página Contribua (1) | O CNPJ aparece também no rodapé; o seletor acha dois |
| `pix.spec.ts` | troca da chave, só sem `E2E_PIX_ALERT_CONFIGURED=false` | O ambiente local não tem destinatários do alerta |
| `settings.spec.ts` | BR-048 (1) | O teste procura "Célula" no JSON, que vem com o acento escapado |

## TestSprite final (T104)

32 de 32 casos aprovados (17 de telas e 15 de API): `testsprite_tests/testsprite-mcp-test-report-almoxarifado-final.md`.

## Pendente (T105)

- Validar em homologação.
- Publicar em produção (segunda a quarta, 9h–18h) e conceder o papel pelo runbook `docs/runbooks/provisionar-usuario.md`, seção 8.

## Fase 10: relatório de consumo (US7, T106 a T113)

**Data**: 2026-12-01 · Mesmo ambiente descrito acima.

| Portão | Resultado |
|---|---|
| Pest completo | 2.314 passaram, 2 pulados; cobertura 97,8% (`ConsumptionReport` e `ExportConsumptionReport`: 100%) |
| Pint, PHPStan | sem erros |
| typecheck, ESLint, Prettier (frontend), Vitest | sem erros; 66 arquivos de teste, com prazo de 60 s |
| Build e `bundle:check` | dentro do orçamento |
| Playwright, `inventory.spec.ts`, banco limpo | 8 de 8 |
| TestSprite | 5 de 5 (`testsprite_tests/testsprite-mcp-test-report-almoxarifado-us7.md`) |

Conferidos por imagem: a tela em 1280 e 360 px (sem rolagem lateral) e o PDF gerado.

**Não foi feito**: o Playwright completo das outras áreas, a medição de desempenho do relatório com volume grande, a abertura da planilha no Excel (o formato é o mesmo da lista de itens) e o teste com leitor de tela.

**Limitação conhecida**: uma saída lançada por engano e corrigida com uma entrada continua somando no consumo (o histórico não se apaga, BR-098). O manual avisa.
