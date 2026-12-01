<?php

declare(strict_types=1);

use App\Modules\Inventory\Enums\InventoryHistoryKind;
use App\Modules\Inventory\Models\InventoryHistoryEntry;
use App\Modules\Inventory\Models\InventoryItem;
use Illuminate\Support\Facades\DB;

use function Pest\Laravel\getJson;
use function Pest\Laravel\patchJson;
use function Pest\Laravel\postJson;

/*
| `GET /api/admin/inventory/movements` (spec 002, US6; FR-023): as movimentações de todos os itens, com filtros.
*/

/**
 * Uma movimentação gravada direto, com a data que o teste precisa (em UTC).
 *
 * @param  array<string, mixed>  $attributes
 */
function movementAt(string $utc, array $attributes = [], InventoryHistoryKind $kind = InventoryHistoryKind::Entrada): InventoryHistoryEntry
{
    return InventoryHistoryEntry::factory()->movement($kind, 1, 0)->create(['created_at' => $utc, ...$attributes]);
}

/** @return list<int> os ids devolvidos, na ordem */
function movementIds(string $query = ''): array
{
    return array_column(getJson("/api/admin/inventory/movements{$query}")->assertOk()->json('data'), 'id');
}

it('lista só as movimentações, da mais recente para a mais antiga, com o item e quem registrou', function () {
    $user = asStaff('ALMOXARIFADO', ['name' => 'Alice Almoxarife']);
    $item = postJson('/api/admin/inventory/items', [
        'name' => 'Copo plástico', 'category' => 'DESCARTAVEIS', 'kind' => 'CONSUMO', 'unit' => 'PACOTE', 'initial_quantity' => 5,
    ])->assertCreated()->json('data');
    $base = "/api/admin/inventory/items/{$item['id']}";
    patchJson($base, ['version' => 1, 'location' => 'Cozinha'])->assertOk();
    postJson("{$base}/movements", ['type' => 'ENTRADA', 'quantity' => 3])->assertCreated();
    postJson("{$base}/movements", ['type' => 'SAIDA', 'quantity' => 2, 'note' => 'Culto de domingo'])->assertCreated();
    postJson("{$base}/movements", ['type' => 'AJUSTE', 'counted_quantity' => 0, 'note' => 'Contagem'])->assertCreated();
    postJson("{$base}/deactivate")->assertOk();

    $response = getJson('/api/admin/inventory/movements')
        ->assertOk()
        ->assertJsonPath('meta.page', 1)
        ->assertJsonPath('meta.per_page', 25)
        ->assertJsonPath('meta.total', 4)
        ->assertJsonPath('meta.actors', [['id' => $user->getKey(), 'name' => 'Alice Almoxarife', 'is_active' => true]]);

    expect(array_column($response->json('data'), 'kind'))->toBe(['AJUSTE', 'SAIDA', 'ENTRADA', 'SALDO_INICIAL']);
    expect($response->json('data.1'))->toMatchArray([
        'quantity_delta' => -2,
        'balance_before' => 8,
        'balance_after' => 6,
        'note' => 'Culto de domingo',
        'item' => ['id' => $item['id'], 'name' => 'Copo plástico', 'unit' => 'PACOTE'],
        'actor' => ['id' => $user->getKey(), 'name' => 'Alice Almoxarife', 'is_active' => true],
    ]);
});

it('pagina de 25 em 25', function () {
    asStaffWith(['estoque.read']);
    $item = InventoryItem::factory()->create();
    InventoryHistoryEntry::factory()->count(27)->movement(InventoryHistoryKind::Entrada, 1, 0)->create(['item_id' => $item->getKey()]);

    expect(movementIds())->toHaveCount(25)
        ->and(movementIds('?page=2'))->toHaveCount(2)
        ->and(movementIds('?per_page=100'))->toHaveCount(27);
    getJson('/api/admin/inventory/movements')->assertJsonPath('meta.total', 27)->assertJsonPath('meta.last_page', 2);
});

it('filtra o período pelo dia de Brasília, com os dois extremos incluídos', function () {
    asStaffWith(['estoque.read']);
    $eveOfDay = movementAt('2026-11-10 02:59:59'); // 09/11 23h59 em Brasília
    $firstMinute = movementAt('2026-11-10 03:00:00'); // 10/11 00h00
    $lateNight = movementAt('2026-11-11 02:30:00'); // 10/11 23h30
    $nextDay = movementAt('2026-11-11 03:00:00'); // 11/11 00h00
    $id = fn (InventoryHistoryEntry $entry) => (int) $entry->getKey();

    expect(movementIds('?from=2026-11-10&to=2026-11-10'))->toBe([$id($lateNight), $id($firstMinute)])
        ->and(movementIds('?from=2026-11-11'))->toBe([$id($nextDay)])
        ->and(movementIds('?to=2026-11-09'))->toBe([$id($eveOfDay)]);
});

it('filtra por tipo, item e quem registrou, sozinhos e juntos', function () {
    $alice = userWithRole('ALMOXARIFADO', ['name' => 'Alice']);
    $bruno = userWithRole('ALMOXARIFADO', ['name' => 'Bruno', 'is_active' => false]);
    $cups = InventoryItem::factory()->create();
    $soap = InventoryItem::factory()->create();
    $in = movementAt('2026-11-01 12:00:00', ['item_id' => $cups->getKey(), 'actor_user_id' => $alice->getKey()]);
    $out = movementAt('2026-11-02 12:00:00', ['item_id' => $cups->getKey(), 'actor_user_id' => $bruno->getKey()], InventoryHistoryKind::Saida);
    $other = movementAt('2026-11-03 12:00:00', ['item_id' => $soap->getKey(), 'actor_user_id' => $bruno->getKey()], InventoryHistoryKind::Saida);
    // Uma ocorrência de cadastro não é movimentação nem conta como autor de uma
    InventoryHistoryEntry::factory()->create(['item_id' => $cups->getKey()]);
    asStaffWith(['estoque.read']);
    $id = fn (InventoryHistoryEntry $entry) => (int) $entry->getKey();

    expect(movementIds('?type=SAIDA'))->toBe([$id($other), $id($out)])
        ->and(movementIds("?item_id={$cups->getKey()}"))->toBe([$id($out), $id($in)])
        ->and(movementIds("?actor_id={$alice->getKey()}"))->toBe([$id($in)])
        ->and(movementIds("?type=SAIDA&item_id={$cups->getKey()}&actor_id={$bruno->getKey()}"))->toBe([$id($out)])
        ->and(movementIds('?item_id=999999'))->toBe([]);

    // As opções do filtro não encolhem com os filtros, e a conta desativada continua nelas
    getJson("/api/admin/inventory/movements?actor_id={$alice->getKey()}")->assertJsonPath('meta.actors', [
        ['id' => $alice->getKey(), 'name' => 'Alice', 'is_active' => true],
        ['id' => $bruno->getKey(), 'name' => 'Bruno', 'is_active' => false],
    ]);
});

it('recusa filtros inválidos', function (string $query, string $field) {
    asStaffWith(['estoque.read']);

    getJson("/api/admin/inventory/movements?{$query}")
        ->assertStatus(422)
        ->assertJsonPath('error.code', 'VALIDATION_ERROR')
        ->assertJsonPath('error.details.0.field', $field);
})->with([
    'data final antes da inicial' => ['from=2026-11-10&to=2026-11-09', 'to'],
    'data em outro formato' => ['from=10/11/2026', 'from'],
    'tipo que não é movimentação' => ['type=CADASTRO', 'type'],
    'item que não é número' => ['item_id=abc', 'item_id'],
    'autor zero' => ['actor_id=0', 'actor_id'],
    'per_page acima do máximo' => ['per_page=101', 'per_page'],
]);

it('não tem consultas N+1: o número de consultas não cresce com as movimentações', function () {
    asStaffWith(['estoque.read']);
    movementAt('2026-11-01 12:00:00');
    getJson('/api/admin/inventory/movements')->assertOk();
    DB::enableQueryLog();
    DB::flushQueryLog();
    getJson('/api/admin/inventory/movements')->assertOk();
    $few = count(DB::getQueryLog());

    foreach (range(1, 10) as $minute) {
        movementAt(sprintf('2026-11-01 13:%02d:00', $minute));
    }
    DB::flushQueryLog();
    getJson('/api/admin/inventory/movements')->assertOk();

    expect(count(DB::getQueryLog()))->toBeLessThanOrEqual($few);
});

it('BR-076 as movimentações são de quem consulta ou gerencia o estoque', function () {
    asStaffWith(['users.read']);

    getJson('/api/admin/inventory/movements')->assertForbidden()->assertJsonPath('error.code', 'FORBIDDEN');
});
