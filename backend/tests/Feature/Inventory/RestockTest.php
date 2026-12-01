<?php

declare(strict_types=1);

use App\Modules\Inventory\Models\InventoryItem;

use function Pest\Laravel\getJson;
use function Pest\Laravel\postJson;

/*
| O selo "Repor" (spec 002, US5; BR-099): item ativo, com estoque mínimo definido e saldo igual ou menor que ele.
*/

/** Um item com saldo e mínimo, como o painel o deixaria. */
function restockItem(string $name, int $quantity, ?int $minimum): InventoryItem
{
    return InventoryItem::factory()->withInitialBalance($quantity)->create([
        'name' => $name,
        'minimum_quantity' => $minimum,
    ]);
}

/** @return list<string> os nomes devolvidos pela lista */
function restockNames(string $query): array
{
    return array_column(getJson("/api/admin/inventory/items?{$query}")->assertOk()->json('data'), 'name');
}

it('BR-099 marca "Repor" só no item ativo com mínimo e saldo igual ou menor', function (int $quantity, ?int $minimum, bool $expected) {
    asStaff('ALMOXARIFADO');
    $item = restockItem('Copo plástico', $quantity, $minimum);

    getJson("/api/admin/inventory/items/{$item->getKey()}")->assertOk()->assertJsonPath('data.needs_restock', $expected);
    getJson('/api/admin/inventory/items')->assertOk()->assertJsonPath('data.0.needs_restock', $expected);
    getJson('/api/admin/inventory/summary')->assertOk()->assertExactJson(['data' => ['below_minimum_count' => $expected ? 1 : 0]]);
    expect(restockNames('below_minimum=1'))->toBe($expected ? ['Copo plástico'] : []);
})->with([
    'saldo igual ao mínimo' => [10, 10, true],
    'saldo abaixo do mínimo' => [3, 10, true],
    'saldo zero com mínimo zero' => [0, 0, true],
    'saldo acima do mínimo' => [11, 10, false],
    'sem mínimo definido' => [0, null, false],
]);

it('BR-099 nunca marca um item inativo, mesmo filtrando por todos ou por inativos', function () {
    asStaff('ALMOXARIFADO');
    $item = InventoryItem::factory()->inactive()->create(['minimum_quantity' => 5]);

    getJson("/api/admin/inventory/items/{$item->getKey()}")->assertOk()->assertJsonPath('data.needs_restock', false);
    getJson('/api/admin/inventory/summary')->assertOk()->assertJsonPath('data.below_minimum_count', 0);
    expect(restockNames('below_minimum=1&status=all'))->toBe([])
        ->and(restockNames('below_minimum=1&status=inactive'))->toBe([]);
});

it('BR-099 o filtro combina com os outros filtros e o resumo conta o estoque inteiro', function () {
    asStaffWith(['estoque.read']);
    restockItem('Água sanitária', 1, 5);
    restockItem('Copo plástico', 2, 5);
    restockItem('Detergente', 9, 5);

    expect(restockNames('below_minimum=1'))->toBe(['Água sanitária', 'Copo plástico'])
        ->and(restockNames('below_minimum=true&q=copo'))->toBe(['Copo plástico'])
        ->and(restockNames('below_minimum=0'))->toHaveCount(3)
        ->and(restockNames('below_minimum=false'))->toHaveCount(3);
    getJson('/api/admin/inventory/items?below_minimum=1&per_page=1')->assertOk()->assertJsonPath('meta.total', 2);
    getJson('/api/admin/inventory/summary')->assertOk()->assertJsonPath('data.below_minimum_count', 2);
});

it('BR-099 o aviso aparece quando uma saída chega ao mínimo e some com a entrada', function () {
    asStaff('ALMOXARIFADO');
    $item = restockItem('Copo plástico', 12, 10);
    $movements = "/api/admin/inventory/items/{$item->getKey()}/movements";

    postJson($movements, ['type' => 'SAIDA', 'quantity' => 2])->assertCreated()->assertJsonPath('data.item.needs_restock', true);
    getJson('/api/admin/inventory/summary')->assertJsonPath('data.below_minimum_count', 1);

    postJson($movements, ['type' => 'ENTRADA', 'quantity' => 1])->assertCreated()->assertJsonPath('data.item.needs_restock', false);
    getJson('/api/admin/inventory/summary')->assertJsonPath('data.below_minimum_count', 0);
});

it('recusa um filtro below_minimum que não é sim ou não', function () {
    asStaff('ALMOXARIFADO');

    getJson('/api/admin/inventory/items?below_minimum=talvez')
        ->assertStatus(422)
        ->assertJsonPath('error.details.0.field', 'below_minimum');
});

it('BR-076 o resumo é de quem consulta ou gerencia o estoque', function () {
    asStaffWith(['users.read']);

    getJson('/api/admin/inventory/summary')->assertForbidden()->assertJsonPath('error.code', 'FORBIDDEN');
});
