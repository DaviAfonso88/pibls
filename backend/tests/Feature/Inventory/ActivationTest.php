<?php

declare(strict_types=1);

use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Platform\Models\AuditLog;

use function Pest\Laravel\postJson;

/*
| Desativação e reativação de item (spec 002, US1; BR-096).
*/

function activationUrl(InventoryItem $item, string $action): string
{
    return "/api/admin/inventory/items/{$item->getKey()}/{$action}";
}

it('BR-096 não desativa item com saldo', function () {
    $item = InventoryItem::factory()->withInitialBalance(3)->create();
    asStaff('ALMOXARIFADO');

    postJson(activationUrl($item, 'deactivate'))
        ->assertStatus(409)
        ->assertJsonPath('error.code', 'ITEM_HAS_STOCK')
        ->assertJsonPath('error.message', 'Zere o saldo com uma saída ou um ajuste antes de desativar o item.');

    expect($item->refresh()->is_active)->toBeTrue()
        ->and($item->version)->toBe(1)
        ->and($item->history()->count())->toBe(2);
});

it('BR-096 desativa item sem saldo, com a ocorrência, a versão e a auditoria', function () {
    $item = InventoryItem::factory()->withInitialBalance(0)->create(['name' => 'Toalha de mesa']);
    $actor = asStaff('ALMOXARIFADO');

    postJson(activationUrl($item, 'deactivate'))
        ->assertOk()
        ->assertJsonPath('data.is_active', false)
        ->assertJsonPath('data.version', 2)
        ->assertJsonPath('data.updated_by.id', $actor->getKey());

    $entry = $item->history()->latest('id')->firstOrFail();
    $audit = AuditLog::query()->where('action', 'inventory_item.deactivated')->sole();

    expect($entry->kind->value)->toBe('DESATIVACAO')
        ->and($entry->actor_user_id)->toBe($actor->getKey())
        ->and([$entry->changes, $entry->quantity_delta, $entry->note])->toBe([null, null, null])
        ->and($audit->resource_id)->toBe((string) $item->getKey())
        ->and($audit->changes['after']['label'])->toBe('Toalha de mesa');
});

it('reativa o item, com a ocorrência, a versão e a auditoria', function () {
    $item = InventoryItem::factory()->inactive()->create();
    $actor = asStaff('ALMOXARIFADO');

    postJson(activationUrl($item, 'reactivate'))
        ->assertOk()
        ->assertJsonPath('data.is_active', true)
        ->assertJsonPath('data.version', 2)
        ->assertJsonPath('data.updated_by.id', $actor->getKey());

    expect($item->history()->latest('id')->firstOrFail()->kind->value)->toBe('REATIVACAO')
        ->and(AuditLog::query()->where('action', 'inventory_item.reactivated')->count())->toBe(1);
});

it('repetir a ação não grava ocorrência nem auditoria nova', function (string $action, bool $active, string $audit) {
    $item = InventoryItem::factory()->create(['is_active' => $active]);
    asStaff('ALMOXARIFADO');

    postJson(activationUrl($item, $action))
        ->assertOk()
        ->assertJsonPath('data.is_active', $active)
        ->assertJsonPath('data.version', 1);

    expect($item->history()->count())->toBe(0)
        ->and(AuditLog::query()->where('action', $audit)->count())->toBe(0);
})->with([
    'desativar o inativo' => ['deactivate', false, 'inventory_item.deactivated'],
    'reativar o ativo' => ['reactivate', true, 'inventory_item.reactivated'],
]);

it('responde 404 para item que não existe', function (string $action) {
    asStaff('ALMOXARIFADO');

    postJson("/api/admin/inventory/items/999999/{$action}")->assertNotFound()->assertJsonPath('error.code', 'NOT_FOUND');
})->with(['deactivate', 'reactivate']);

it('BR-098 não existe rota para excluir um item', function () {
    $item = InventoryItem::factory()->create();
    asStaff('ALMOXARIFADO');

    $this->deleteJson("/api/admin/inventory/items/{$item->getKey()}")->assertStatus(405);

    expect($item->refresh()->exists)->toBeTrue();
});
