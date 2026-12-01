<?php

declare(strict_types=1);

use App\Modules\Inventory\Enums\InventoryHistoryKind;
use App\Modules\Inventory\Models\InventoryHistoryEntry;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Platform\Models\AuditLog;
use Carbon\CarbonImmutable;

use function Pest\Laravel\get;
use function Pest\Laravel\getJson;
use function Pest\Laravel\postJson;

/*
| `GET /api/admin/inventory/consumption` e a planilha dele (spec 002, US7; FR-026, FR-027, BR-101).
*/

const CONSUMPTION = '/api/admin/inventory/consumption';

/** Uma saída gravada direto, com a data que o teste precisa (em UTC). */
function withdrawalAt(InventoryItem $item, int $quantity, string $utc): void
{
    InventoryHistoryEntry::factory()
        ->movement(InventoryHistoryKind::Saida, -$quantity, 500)
        ->create(['item_id' => $item->getKey(), 'created_at' => $utc]);
}

/** @return list<string> */
function consumedNames(string $query): array
{
    return array_column(array_column(getJson(CONSUMPTION.$query)->assertOk()->json('data'), 'item'), 'name');
}

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-01 15:00:00', 'UTC'));
});

it('BR-101 o consumo é a soma das saídas; entrada, saldo inicial e ajuste não contam', function () {
    asStaff('ALMOXARIFADO');
    $item = postJson('/api/admin/inventory/items', [
        'name' => 'Copo plástico', 'category' => 'DESCARTAVEIS', 'kind' => 'CONSUMO', 'unit' => 'PACOTE', 'initial_quantity' => 30,
    ])->assertCreated()->json('data');
    $movements = "/api/admin/inventory/items/{$item['id']}/movements";
    postJson($movements, ['type' => 'SAIDA', 'quantity' => 5])->assertCreated();
    postJson($movements, ['type' => 'ENTRADA', 'quantity' => 10])->assertCreated();
    postJson($movements, ['type' => 'SAIDA', 'quantity' => 7])->assertCreated();
    postJson($movements, ['type' => 'AJUSTE', 'counted_quantity' => 2, 'note' => 'Contagem'])->assertCreated();

    getJson(CONSUMPTION.'?year=2026&months[]=12')
        ->assertOk()
        ->assertExactJson([
            'data' => [[
                'item' => [
                    'id' => $item['id'], 'name' => 'Copo plástico', 'category' => 'DESCARTAVEIS', 'kind' => 'CONSUMO',
                    'unit' => 'PACOTE', 'is_active' => true,
                ],
                'by_month' => [['month' => 12, 'quantity' => 12]],
                'total' => 12,
                'withdrawals' => 2,
            ]],
            'meta' => ['year' => 2026, 'months' => [12], 'whole_year' => false, 'years' => [2026], 'withdrawals' => 2],
        ]);
});

it('BR-101 o mês segue o calendário de Brasília', function () {
    asStaffWith(['estoque.read']);
    $item = InventoryItem::factory()->create();
    withdrawalAt($item, 1, '2026-10-01 02:59:59'); // 30/09 23h59 em Brasília
    withdrawalAt($item, 2, '2026-10-01 03:00:00'); // 01/10 00h00
    withdrawalAt($item, 4, '2026-11-01 02:59:59'); // 31/10 23h59
    withdrawalAt($item, 8, '2026-11-01 03:00:00'); // 01/11 00h00

    getJson(CONSUMPTION.'?year=2026&months[]=10')->assertOk()->assertJsonPath('data.0.total', 6);
    getJson(CONSUMPTION.'?year=2026&months[]=9')->assertOk()->assertJsonPath('data.0.total', 1);
});

it('FR-026 soma os meses escolhidos, mesmo salteados, em ordem e sem repetir', function () {
    asStaffWith(['estoque.read']);
    $item = InventoryItem::factory()->create();
    withdrawalAt($item, 3, '2026-01-15 12:00:00');
    withdrawalAt($item, 5, '2026-02-15 12:00:00');
    withdrawalAt($item, 7, '2026-05-15 12:00:00');
    withdrawalAt($item, 100, '2025-05-15 12:00:00');

    getJson(CONSUMPTION.'?year=2026&months[]=5&months[]=1&months[]=3&months[]=5')
        ->assertOk()
        ->assertJsonPath('meta.months', [1, 3, 5])
        ->assertJsonPath('data.0.by_month', [
            ['month' => 1, 'quantity' => 3], ['month' => 3, 'quantity' => 0], ['month' => 5, 'quantity' => 7],
        ])
        ->assertJsonPath('data.0.total', 10)
        ->assertJsonPath('data.0.withdrawals', 2);
});

it('FR-026 sem meses, cobre o ano inteiro; no ano corrente, até o mês de hoje', function () {
    asStaffWith(['estoque.read']);
    $item = InventoryItem::factory()->create();
    withdrawalAt($item, 2, '2025-12-31 12:00:00');
    withdrawalAt($item, 3, '2026-03-10 12:00:00');

    getJson(CONSUMPTION)
        ->assertOk()
        ->assertJsonPath('meta.year', 2026)
        ->assertJsonPath('meta.whole_year', true)
        ->assertJsonPath('meta.months', range(1, 12))
        ->assertJsonPath('meta.years', [2026, 2025])
        ->assertJsonPath('data.0.total', 3);
    getJson(CONSUMPTION.'?year=2025')->assertOk()->assertJsonPath('meta.months', range(1, 12))->assertJsonPath('data.0.total', 2);

    $this->travelTo(CarbonImmutable::parse('2026-04-01 02:00:00', 'UTC')); // ainda 31/03 em Brasília
    getJson(CONSUMPTION)->assertOk()->assertJsonPath('meta.months', [1, 2, 3]);
});

it('ordena por categoria e nome, inclui item inativo e deixa de fora o item sem saída', function () {
    asStaffWith(['estoque.read']);
    $broom = InventoryItem::factory()->create(['name' => 'Vassoura', 'category' => 'LIMPEZA_HIGIENE']);
    $soap = InventoryItem::factory()->create(['name' => 'Álcool', 'category' => 'LIMPEZA_HIGIENE']);
    $paper = InventoryItem::factory()->inactive()->create(['name' => 'Papel', 'category' => 'ESCRITORIO']);
    InventoryItem::factory()->create(['name' => 'Sem saída']);
    foreach ([$broom, $soap, $paper] as $item) {
        withdrawalAt($item, 1, '2026-11-10 12:00:00');
    }

    expect(consumedNames('?year=2026'))->toBe(['Papel', 'Álcool', 'Vassoura']);
    getJson(CONSUMPTION.'?year=2026')->assertJsonPath('data.0.item.is_active', false)->assertJsonPath('meta.withdrawals', 3);
});

it('filtra por categoria e tipo', function () {
    asStaffWith(['estoque.read']);
    $cup = InventoryItem::factory()->create(['name' => 'Copo', 'category' => 'DESCARTAVEIS']);
    $chair = InventoryItem::factory()->patrimonio()->create(['name' => 'Cadeira']);
    withdrawalAt($cup, 1, '2026-11-10 12:00:00');
    withdrawalAt($chair, 1, '2026-11-10 12:00:00');

    expect(consumedNames('?category=DESCARTAVEIS'))->toBe(['Copo'])
        ->and(consumedNames('?kind=PATRIMONIO'))->toBe(['Cadeira'])
        ->and(consumedNames('?category=DESCARTAVEIS&kind=PATRIMONIO'))->toBe([]);
    getJson(CONSUMPTION.'?category=DESCARTAVEIS&kind=PATRIMONIO')->assertJsonPath('meta.withdrawals', 0);
});

it('sem nenhuma saída, devolve o relatório vazio com o ano atual', function () {
    asStaffWith(['estoque.read']);

    getJson(CONSUMPTION)->assertOk()->assertJsonPath('data', [])->assertJsonPath('meta.years', [2026]);
});

it('recusa filtro inválido', function (string $query, string $field) {
    asStaffWith(['estoque.read']);

    getJson(CONSUMPTION.$query)->assertUnprocessable()->assertJsonPath('error.details.0.field', $field);
})->with([
    'ano antigo demais' => ['?year=1999', 'year'],
    'mês 13' => ['?months[]=13', 'months.0'],
    'meses fora de lista' => ['?months=3', 'months'],
    'categoria desconhecida' => ['?category=X', 'category'],
    'tipo desconhecido' => ['?kind=X', 'kind'],
]);

it('FR-027 a planilha traz uma coluna por mês, o total e o nome do período', function () {
    asStaffWith(['estoque.read']);
    $item = InventoryItem::factory()->create(['name' => '=Copo', 'category' => 'DESCARTAVEIS', 'unit' => 'PACOTE']);
    withdrawalAt($item, 5, '2026-10-10 12:00:00');
    withdrawalAt($item, 2, '2026-11-10 12:00:00');

    $response = get(CONSUMPTION.'/export.csv?year=2026&months[]=10&months[]=11')->assertOk()
        ->assertHeader('Content-Type', 'text/csv; charset=UTF-8')
        ->assertHeader('Content-Disposition', 'attachment; filename="consumo-almoxarifado-2026-10_11.csv"');

    expect($response->streamedContent())->toBe(
        "\xEF\xBB\xBFItem;Categoria;Tipo;Unidade;Outubro/2026;Novembro/2026;Total usado;Saídas registradas\r\n"
        ."'=Copo;Descartáveis;Material de consumo;Pacote;5;2;7;2\r\n",
    );
});

it('FR-025 a planilha do consumo entra na auditoria com o período e os filtros', function () {
    $user = asStaffWith(['estoque.read']);

    get(CONSUMPTION.'/export.csv?category=DESCARTAVEIS')->assertOk()
        ->assertHeader('Content-Disposition', 'attachment; filename="consumo-almoxarifado-2026.csv"');

    $log = AuditLog::query()->where('action', 'inventory.exported')->sole();
    expect($log->actor_user_id)->toBe($user->getKey())
        ->and($log->changes)->toEqual([
            'report' => 'consumption', 'count' => 0, 'year' => 2026, 'months' => range(1, 12),
            'category' => 'DESCARTAVEIS', 'kind' => null,
        ]);
});

it('limita a exportação como as outras planilhas', function () {
    asStaffWith(['estoque.read']);

    foreach (range(1, 10) as $ignored) {
        get(CONSUMPTION.'/export.csv')->assertOk();
    }

    getJson(CONSUMPTION.'/export.csv')->assertTooManyRequests();
});
