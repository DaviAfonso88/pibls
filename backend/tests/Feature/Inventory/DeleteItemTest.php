<?php

declare(strict_types=1);

use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Platform\Models\AuditLog;
use Illuminate\Support\Facades\DB;

use function Pest\Laravel\deleteJson;
use function Pest\Laravel\postJson;

/*
| Exclusão de um item cadastrado por engano (BR-102, ADR-030).
*/

function deletionUrl(InventoryItem $item): string
{
    return "/api/admin/inventory/items/{$item->getKey()}";
}

function historyRowsOf(InventoryItem $item): int
{
    return DB::table('inventory_history')->where('item_id', $item->getKey())->count();
}

it('BR-102 exclui o item sem movimentação, com o histórico de cadastro, e audita', function (int $initial) {
    $item = InventoryItem::factory()->withInitialBalance($initial)->create(['name' => 'Cadastro errado']);
    $other = InventoryItem::factory()->withInitialBalance(2)->create();
    $actor = asStaff('ALMOXARIFADO');

    deleteJson(deletionUrl($item))->assertNoContent();

    $audit = AuditLog::query()->where('action', 'inventory_item.deleted')->sole();

    expect(InventoryItem::query()->find($item->getKey()))->toBeNull()
        ->and(historyRowsOf($item))->toBe(0)
        ->and(historyRowsOf($other))->toBe(2)
        ->and($audit->resource_id)->toBe((string) $item->getKey())
        ->and($audit->actor_user_id)->toBe($actor->getKey())
        ->and($audit->changes['before']['label'])->toBe('Cadastro errado')
        ->and($audit->changes['before']['quantity'])->toBe($initial);
})->with([
    'sem saldo inicial' => 0,
    'só com o saldo inicial' => 7,
]);

it('BR-102 exclui também o item inativo sem movimentação', function () {
    $item = InventoryItem::factory()->inactive()->create();
    asStaff('ALMOXARIFADO');

    deleteJson(deletionUrl($item))->assertNoContent();

    expect(InventoryItem::query()->find($item->getKey()))->toBeNull();
});

it('BR-102 recusa excluir o item com entrada, saída ou ajuste', function (array $movement) {
    $item = InventoryItem::factory()->withInitialBalance(5)->create();
    asStaff('ALMOXARIFADO');
    postJson(deletionUrl($item).'/movements', $movement)->assertCreated();

    deleteJson(deletionUrl($item))
        ->assertStatus(409)
        ->assertJsonPath('error.code', 'ITEM_HAS_MOVEMENTS')
        ->assertJsonPath(
            'error.message',
            'Este item já tem movimentações e não pode ser excluído. Use a desativação para tirá-lo da lista.',
        );

    expect($item->refresh()->exists)->toBeTrue()
        ->and(historyRowsOf($item))->toBe(3)
        ->and(AuditLog::query()->where('action', 'inventory_item.deleted')->count())->toBe(0);
})->with([
    'entrada' => [['type' => 'ENTRADA', 'quantity' => 1]],
    'saída' => [['type' => 'SAIDA', 'quantity' => 5]],
    'ajuste' => [['type' => 'AJUSTE', 'counted_quantity' => 4, 'note' => 'Contagem']],
]);

it('BR-102 libera o nome do item excluído para um novo cadastro', function () {
    $body = ['name' => 'Caneta azul', 'category' => 'OUTROS', 'kind' => 'CONSUMO', 'unit' => 'UNIDADE', 'initial_quantity' => 3];
    asStaff('ALMOXARIFADO');
    $id = postJson('/api/admin/inventory/items', $body)->assertCreated()->json('data.id');

    deleteJson("/api/admin/inventory/items/{$id}")->assertNoContent();

    postJson('/api/admin/inventory/items', $body)->assertCreated();
});

it('BR-102 responde 404 para item que não existe', function () {
    asStaff('ALMOXARIFADO');

    deleteJson('/api/admin/inventory/items/999999')->assertNotFound()->assertJsonPath('error.code', 'NOT_FOUND');
});
