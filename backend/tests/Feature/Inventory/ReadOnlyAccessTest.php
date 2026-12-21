<?php

declare(strict_types=1);

use App\Modules\Inventory\Models\InventoryHistoryEntry;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Platform\Models\AuditLog;
use Illuminate\Support\Facades\DB;

use function Pest\Laravel\getJson;

/*
| Quem só consulta o estoque (spec 002, US4; BR-076): vê tudo e não altera nada.
*/

beforeEach(function () {
    $this->active = InventoryItem::factory()->withInitialBalance(5)->create();
    $this->empty = InventoryItem::factory()->withInitialBalance(0)->create();
    $this->inactive = InventoryItem::factory()->inactive()->create();
});

/** @return list<string> as três leituras */
function inventoryReads(InventoryItem $item): array
{
    $base = "/api/admin/inventory/items/{$item->getKey()}";

    return ['/api/admin/inventory/items', $base, "{$base}/history"];
}

/**
 * Todas as escritas, cada uma com um corpo válido: quem pode, passa.
 *
 * @return list<array{0: string, 1: string, 2: array<string, mixed>}>
 */
function inventoryWrites(InventoryItem $active, InventoryItem $empty, InventoryItem $inactive): array
{
    $items = '/api/admin/inventory/items';

    return [
        ['POST', $items, ['name' => 'Item de quem consulta', 'category' => 'OUTROS', 'kind' => 'CONSUMO', 'unit' => 'UNIDADE', 'initial_quantity' => 1]],
        ['PATCH', "{$items}/{$active->getKey()}", ['version' => 1, 'location' => 'Outro lugar']],
        ['DELETE', "{$items}/{$empty->getKey()}", []],
        ['POST', "{$items}/{$empty->getKey()}/deactivate", []],
        ['POST', "{$items}/{$inactive->getKey()}/reactivate", []],
        ['POST', "{$items}/{$active->getKey()}/movements", ['type' => 'ENTRADA', 'quantity' => 1]],
        ['POST', "{$items}/{$active->getKey()}/movements", ['type' => 'SAIDA', 'quantity' => 1]],
        ['POST', "{$items}/{$active->getKey()}/movements", ['type' => 'AJUSTE', 'counted_quantity' => 2, 'note' => 'Contagem']],
    ];
}

/** Tudo o que uma escrita do almoxarifado poderia mudar. */
function inventorySnapshot(): array
{
    return [
        DB::table('inventory_items')->orderBy('id')->get()->map(fn (object $row) => (array) $row)->all(),
        InventoryHistoryEntry::query()->count(),
        AuditLog::query()->where('action', 'like', 'inventory%')->count(),
    ];
}

it('BR-076 só com estoque.read, lê a lista, o item e o histórico', function () {
    asStaffWith(['estoque.read']);

    foreach (inventoryReads($this->active) as $url) {
        getJson($url)->assertOk();
    }
});

it('BR-076 só com estoque.read, toda escrita é recusada e nada muda', function () {
    asStaffWith(['estoque.read']);
    $before = inventorySnapshot();

    foreach (inventoryWrites($this->active, $this->empty, $this->inactive) as [$method, $url, $body]) {
        $this->json($method, $url, $body)->assertForbidden()->assertJsonPath('error.code', 'FORBIDDEN');
    }

    expect(inventorySnapshot())->toEqual($before);
});

it('BR-076 sem nenhuma permissão do estoque, recusa leitura e escrita', function () {
    asStaffWith(['users.read']);
    $before = inventorySnapshot();

    foreach (inventoryReads($this->active) as $url) {
        getJson($url)->assertForbidden();
    }

    foreach (inventoryWrites($this->active, $this->empty, $this->inactive) as [$method, $url, $body]) {
        $this->json($method, $url, $body)->assertForbidden();
    }

    expect(inventorySnapshot())->toEqual($before);
});
