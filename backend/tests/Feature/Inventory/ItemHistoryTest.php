<?php

declare(strict_types=1);

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Models\InventoryHistoryEntry;
use App\Modules\Inventory\Models\InventoryItem;

use function Pest\Laravel\deleteJson;
use function Pest\Laravel\getJson;
use function Pest\Laravel\patchJson;
use function Pest\Laravel\postJson;

/*
| O histórico de um item (spec 002, US3; FR-018 a FR-020; BR-098).
*/

function historyUrl(int|string $item, string $query = ''): string
{
    return "/api/admin/inventory/items/{$item}/history{$query}";
}

it('mostra os oito tipos de ocorrência, da mais recente para a mais antiga, cada um com os seus campos', function () {
    $actor = asStaff('ALMOXARIFADO');
    $id = (int) postJson('/api/admin/inventory/items', [
        'name' => 'Toalha de mesa', 'category' => 'COPA_COZINHA', 'kind' => 'CONSUMO', 'unit' => 'UNIDADE',
        'location' => 'Cantina', 'initial_quantity' => 30,
    ])->assertCreated()->json('data.id');
    $base = "/api/admin/inventory/items/{$id}";

    patchJson($base, ['version' => 1, 'location' => 'Almoxarifado'])->assertOk();
    postJson("{$base}/movements", ['type' => 'ENTRADA', 'quantity' => 5, 'note' => 'Doação'])->assertCreated();
    postJson("{$base}/movements", ['type' => 'SAIDA', 'quantity' => 10])->assertCreated();
    postJson("{$base}/movements", ['type' => 'AJUSTE', 'counted_quantity' => 0, 'note' => 'Inventário'])->assertCreated();
    postJson("{$base}/deactivate")->assertOk();
    postJson("{$base}/reactivate")->assertOk();

    $response = getJson(historyUrl($id))
        ->assertOk()
        ->assertJsonPath('meta', ['page' => 1, 'per_page' => 25, 'total' => 8, 'last_page' => 1]);
    $entries = collect($response->json('data'));

    expect($entries->pluck('kind')->all())->toBe([
        'REATIVACAO', 'DESATIVACAO', 'AJUSTE', 'SAIDA', 'ENTRADA', 'ALTERACAO', 'SALDO_INICIAL', 'CADASTRO',
    ])->and($entries->pluck('actor')->unique()->values()->all())->toEqual([
        ['id' => $actor->getKey(), 'name' => $actor->name, 'is_active' => true],
    ])->and($entries->every(fn (array $entry) => preg_match('/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/', $entry['created_at']) === 1))->toBeTrue();

    $quantities = fn (array $entry) => [$entry['quantity_delta'], $entry['balance_before'], $entry['balance_after'], $entry['note']];

    expect($quantities($entries[2]))->toBe([-25, 25, 0, 'Inventário'])
        ->and($quantities($entries[3]))->toBe([-10, 35, 25, null])
        ->and($quantities($entries[4]))->toBe([5, 30, 35, 'Doação'])
        ->and($quantities($entries[6]))->toBe([30, 0, 30, null]);

    foreach ([0, 1, 5, 7] as $data) {
        expect($quantities($entries[$data]))->toBe([null, null, null, null]);
    }

    expect($entries[5]['changes'])->toEqual(['location' => ['before' => 'Cantina', 'after' => 'Almoxarifado']])
        ->and($entries[7]['changes']['name'])->toEqual(['before' => null, 'after' => 'Toalha de mesa'])
        ->and($entries->only([0, 1, 2, 3, 4, 6])->pluck('changes')->filter()->all())->toBe([]);
});

it('pagina de 25 em 25, sem misturar o histórico de outro item', function () {
    $item = InventoryItem::factory()->withInitialBalance(0)->create();
    InventoryItem::factory()->withInitialBalance(4)->create();
    InventoryHistoryEntry::factory()->count(29)->create(['item_id' => $item->getKey()]);
    asStaff('ALMOXARIFADO');
    $newest = (int) $item->history()->max('id');

    getJson(historyUrl($item->getKey()))
        ->assertOk()
        ->assertJsonCount(25, 'data')
        ->assertJsonPath('data.0.id', $newest)
        ->assertJsonPath('meta', ['page' => 1, 'per_page' => 25, 'total' => 30, 'last_page' => 2]);

    getJson(historyUrl($item->getKey(), '?page=2'))
        ->assertOk()
        ->assertJsonCount(5, 'data')
        ->assertJsonPath('data.4.id', (int) $item->history()->min('id'))
        ->assertJsonPath('meta.page', 2);

    getJson(historyUrl($item->getKey(), '?per_page=100'))->assertOk()->assertJsonCount(30, 'data');
});

it('recusa paginação fora dos limites', function (string $query) {
    $item = InventoryItem::factory()->create();
    asStaff('ALMOXARIFADO');

    getJson(historyUrl($item->getKey(), $query))->assertUnprocessable()->assertJsonPath('error.code', 'VALIDATION_ERROR');
})->with(['?page=0', '?page=abc', '?per_page=0', '?per_page=101']);

it('mantém o autor cuja conta foi desativada, marcado como inativo', function () {
    $former = User::factory()->create(['name' => 'Quem Saiu', 'is_active' => false]);
    $item = InventoryItem::factory()->withInitialBalance(2)->create(['created_by' => $former->getKey()]);
    asStaff('ALMOXARIFADO');

    getJson(historyUrl($item->getKey()))
        ->assertOk()
        ->assertJsonPath('data.0.actor', ['id' => $former->getKey(), 'name' => 'Quem Saiu', 'is_active' => false]);
});

it('mostra o histórico do item inativo a quem só consulta', function () {
    $item = InventoryItem::factory()->inactive()->create();
    InventoryHistoryEntry::factory()->create(['item_id' => $item->getKey()]);
    asStaffWith(['estoque.read']);

    getJson(historyUrl($item->getKey()))->assertOk()->assertJsonCount(1, 'data');
});

it('responde 404 para item que não existe', function () {
    asStaff('ALMOXARIFADO');

    getJson(historyUrl(999999))->assertNotFound()->assertJsonPath('error.code', 'NOT_FOUND');
});

it('BR-098 não existe rota para alterar ou excluir ocorrência nem item', function () {
    $item = InventoryItem::factory()->withInitialBalance(5)->create();
    $entry = $item->history()->latest('id')->firstOrFail();
    asStaff('ALMOXARIFADO');
    $before = InventoryHistoryEntry::query()->orderBy('id')->get()->toArray();

    $attempts = [
        patchJson(historyUrl($item->getKey())."/{$entry->getKey()}", ['note' => 'x']),
        deleteJson(historyUrl($item->getKey())."/{$entry->getKey()}"),
        patchJson(historyUrl($item->getKey()), ['note' => 'x']),
        deleteJson(historyUrl($item->getKey())),
        patchJson("/api/admin/inventory/history/{$entry->getKey()}", ['note' => 'x']),
        deleteJson("/api/admin/inventory/history/{$entry->getKey()}"),
        deleteJson("/api/admin/inventory/items/{$item->getKey()}"),
        patchJson("/api/admin/inventory/items/{$item->getKey()}/movements/{$entry->getKey()}", ['note' => 'x']),
        deleteJson("/api/admin/inventory/items/{$item->getKey()}/movements/{$entry->getKey()}"),
    ];

    foreach ($attempts as $attempt) {
        expect($attempt->status())->toBeIn([404, 405]);
    }

    expect(InventoryHistoryEntry::query()->orderBy('id')->get()->toArray())->toEqual($before)
        ->and($item->refresh()->quantity)->toBe(5);
});
