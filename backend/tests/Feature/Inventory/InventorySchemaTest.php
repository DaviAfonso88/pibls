<?php

declare(strict_types=1);

use App\Modules\Inventory\Enums\ConservationState;
use App\Modules\Inventory\Enums\InventoryHistoryKind;
use App\Modules\Inventory\Enums\InventoryItemKind;
use App\Modules\Inventory\Models\InventoryItem;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Schema;

/*
| Tabelas, models e factories da fundação do almoxarifado (data-model.md; T015, T017, T018).
*/

it('as tabelas do almoxarifado têm as colunas do modelo de dados', function () {
    expect(Schema::getColumnListing('inventory_items'))->toEqualCanonicalizing([
        'id', 'name', 'name_normalized', 'category', 'kind', 'unit', 'location', 'minimum_quantity',
        'conservation_state', 'notes', 'quantity', 'is_active', 'version', 'last_movement_at', 'created_by',
        'updated_by', 'created_at', 'updated_at',
    ])->and(Schema::getColumnListing('inventory_history'))->toEqualCanonicalizing([
        'id', 'item_id', 'kind', 'quantity_delta', 'balance_before', 'balance_after', 'note', 'changes',
        'actor_user_id', 'created_at',
    ]);
});

it('BR-090 o banco recusa dois itens com o mesmo nome normalizado', function () {
    InventoryItem::factory()->create(['name' => 'Copo Plástico']);

    expect(fn () => InventoryItem::factory()->create(['name' => 'COPO  PLASTICO']))
        ->toThrow(UniqueConstraintViolationException::class);
});

it('um item novo nasce ativo, na versão 1 e sem saldo', function () {
    $item = InventoryItem::factory()->create()->refresh();

    expect($item->is_active)->toBeTrue()
        ->and($item->version)->toBe(1)
        ->and($item->quantity)->toBe(0)
        ->and($item->last_movement_at)->toBeNull()
        ->and($item->updated_by)->toBe($item->created_by)
        ->and($item->createdBy()->firstOrFail()->getKey())->toBe($item->created_by)
        ->and($item->updatedBy()->firstOrFail()->getKey())->toBe($item->updated_by)
        ->and($item->history()->count())->toBe(0);
});

it('BR-091 a factory com saldo inicial grava CADASTRO e SALDO_INICIAL coerentes com o saldo', function () {
    $item = InventoryItem::factory()->withInitialBalance(30)->create()->refresh();
    $history = $item->history()->orderBy('id')->get();

    expect($history->pluck('kind')->all())->toBe([InventoryHistoryKind::Cadastro, InventoryHistoryKind::SaldoInicial])
        ->and($item->quantity)->toBe(30)
        ->and((int) $item->history()->sum('quantity_delta'))->toBe(30)
        ->and($history[1]->balance_before)->toBe(0)
        ->and($history[1]->balance_after)->toBe(30)
        ->and($history[1]->actor_user_id)->toBe($item->created_by)
        ->and($history[0]->changes)->toHaveKey('name')
        ->and($item->last_movement_at)->not->toBeNull();
});

it('a factory com saldo inicial zero grava só o CADASTRO', function () {
    $item = InventoryItem::factory()->withInitialBalance(0)->create()->refresh();

    expect($item->history()->pluck('kind')->all())->toBe([InventoryHistoryKind::Cadastro])
        ->and($item->last_movement_at)->toBeNull();
});

it('os estados da factory fazem item inativo e item de patrimônio', function () {
    $inactive = InventoryItem::factory()->inactive()->create()->refresh();
    $asset = InventoryItem::factory()->patrimonio()->create()->refresh();

    expect($inactive->is_active)->toBeFalse()
        ->and($inactive->quantity)->toBe(0)
        ->and($asset->kind)->toBe(InventoryItemKind::Patrimonio)
        ->and($asset->conservation_state)->toBeInstanceOf(ConservationState::class);
});
