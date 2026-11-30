<?php

declare(strict_types=1);

use App\Modules\Inventory\Models\InventoryHistoryEntry;
use App\Modules\Inventory\Models\InventoryItem;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

/** @return array<string, mixed> */
function storedHistoryRow(InventoryHistoryEntry $entry): array
{
    return (array) DB::table('inventory_history')->where('id', $entry->getKey())->first();
}

it('BR-098 o histórico do item é só de inclusão', function (Closure $change) {
    $item = InventoryItem::factory()->withInitialBalance(5)->create();
    $entry = $item->history()->where('kind', 'SALDO_INICIAL')->firstOrFail();
    $before = storedHistoryRow($entry);

    expect(fn () => $change($entry))->toThrow(LogicException::class, 'BR-098')
        ->and(storedHistoryRow($entry))->toBe($before)
        ->and(DB::table('inventory_history')->where('item_id', $item->getKey())->count())->toBe(2);
})->with([
    // O parâmetro tipado como `Closure` faz o Pest entregar a função em vez de executá-la
    'update()' => [fn (InventoryHistoryEntry $entry) => $entry->update(['note' => 'mudada'])],
    'save() de uma linha existente' => [function (InventoryHistoryEntry $entry) {
        $entry->quantity_delta = 99;
        $entry->save();
    }],
    'delete()' => [fn (InventoryHistoryEntry $entry) => $entry->delete()],
]);

it('BR-098 o banco não deixa apagar um item que tem histórico', function () {
    $item = InventoryItem::factory()->withInitialBalance(1)->create();

    expect(fn () => DB::table('inventory_items')->where('id', $item->getKey())->delete())
        ->toThrow(QueryException::class);
});
