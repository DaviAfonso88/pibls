<?php

declare(strict_types=1);

use App\Modules\Inventory\Models\InventoryHistoryEntry;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Platform\Models\AuditLog;

use function Pest\Laravel\postJson;

/*
| Entrada, saída e ajuste de contagem (spec 002, US2; BR-091 a BR-095).
*/

function movementsUrl(InventoryItem $item): string
{
    return "/api/admin/inventory/items/{$item->getKey()}/movements";
}

function stockedItem(int $quantity): InventoryItem
{
    return InventoryItem::factory()->withInitialBalance($quantity)->create();
}

/** A soma das movimentações do item: tem de ser sempre o saldo (BR-091). */
function movementSum(InventoryItem $item): int
{
    return (int) $item->history()->sum('quantity_delta');
}

it('registra a entrada com o saldo antes e depois, o autor e a observação', function () {
    $item = stockedItem(10);
    $actor = asStaff('ALMOXARIFADO');

    postJson(movementsUrl($item), ['type' => 'ENTRADA', 'quantity' => 5, 'note' => 'Compra na papelaria'])
        ->assertCreated()
        ->assertJsonPath('data.entry.kind', 'ENTRADA')
        ->assertJsonPath('data.entry.quantity_delta', 5)
        ->assertJsonPath('data.entry.balance_before', 10)
        ->assertJsonPath('data.entry.balance_after', 15)
        ->assertJsonPath('data.entry.note', 'Compra na papelaria')
        ->assertJsonPath('data.entry.changes', null)
        ->assertJsonPath('data.entry.actor.id', $actor->getKey())
        ->assertJsonPath('data.entry.actor.is_active', true)
        ->assertJsonPath('data.item.id', $item->getKey())
        ->assertJsonPath('data.item.quantity', 15)
        ->assertJsonPath('data.item.version', 1);

    expect($item->refresh()->quantity)->toBe(15)
        ->and($item->last_movement_at)->not->toBeNull()
        ->and(movementSum($item))->toBe(15);
});

it('registra a saída sem observação, com a diferença negativa', function () {
    $item = stockedItem(30);
    asStaff('ALMOXARIFADO');

    postJson(movementsUrl($item), ['type' => 'SAIDA', 'quantity' => 30])
        ->assertCreated()
        ->assertJsonPath('data.entry.quantity_delta', -30)
        ->assertJsonPath('data.entry.balance_after', 0)
        ->assertJsonPath('data.entry.note', null)
        ->assertJsonPath('data.item.quantity', 0);
});

it('registra o ajuste para mais e para menos pela quantidade contada', function (int $counted, int $delta) {
    $item = stockedItem(10);
    asStaff('ALMOXARIFADO');

    postJson(movementsUrl($item), ['type' => 'AJUSTE', 'counted_quantity' => $counted, 'note' => 'Inventário'])
        ->assertCreated()
        ->assertJsonPath('data.entry.kind', 'AJUSTE')
        ->assertJsonPath('data.entry.quantity_delta', $delta)
        ->assertJsonPath('data.entry.balance_before', 10)
        ->assertJsonPath('data.entry.balance_after', $counted)
        ->assertJsonPath('data.item.quantity', $counted);
})->with([
    'para mais' => [13, 3],
    'para menos' => [7, -3],
    'zerando' => [0, -10],
]);

it('a movimentação não conta como alteração dos dados do item', function () {
    $item = stockedItem(10);
    $before = $item->refresh()->only(['updated_by', 'version']) + ['updated_at' => $item->updated_at?->toIso8601String()];

    $this->travel(2)->days();
    asStaff('ALMOXARIFADO');
    postJson(movementsUrl($item), ['type' => 'ENTRADA', 'quantity' => 1])->assertCreated();

    $item->refresh();

    expect($item->only(['updated_by', 'version']) + ['updated_at' => $item->updated_at?->toIso8601String()])->toEqual($before)
        ->and($item->last_movement_at?->isToday())->toBeTrue();
});

it('não grava auditoria: o histórico é o registro da movimentação', function () {
    $item = stockedItem(5);
    asStaff('ALMOXARIFADO');
    $audits = AuditLog::query()->count();

    postJson(movementsUrl($item), ['type' => 'SAIDA', 'quantity' => 1, 'note' => 'Culto de domingo'])->assertCreated();

    expect(AuditLog::query()->count())->toBe($audits);
});

it('BR-092 recusa quantidade de entrada ou saída que não seja um inteiro maior que zero', function (string $type, mixed $quantity) {
    $item = stockedItem(10);
    asStaff('ALMOXARIFADO');

    postJson(movementsUrl($item), ['type' => $type, 'quantity' => $quantity])
        ->assertUnprocessable()
        ->assertJsonPath('error.code', 'VALIDATION_ERROR')
        ->assertJsonPath('error.details.0.field', 'quantity')
        ->assertJsonPath('error.details.0.message', 'Informe uma quantidade inteira maior que zero.');

    expect($item->refresh()->quantity)->toBe(10)
        ->and($item->history()->count())->toBe(2);
})->with(['ENTRADA', 'SAIDA'])->with([
    'zero' => [0],
    'negativo' => [-1],
    'decimal' => [1.5],
    'texto' => ['muito'],
    'ausente' => [null],
]);

it('BR-092 recusa quantidade acima de 999.999', function (string $type, string $field) {
    $item = stockedItem(10);
    asStaff('ALMOXARIFADO');

    postJson(movementsUrl($item), ['type' => $type, $field => 1_000_000, 'note' => 'x'])
        ->assertUnprocessable()
        ->assertJsonPath('error.details.0.field', $field);
})->with([
    ['ENTRADA', 'quantity'],
    ['SAIDA', 'quantity'],
    ['AJUSTE', 'counted_quantity'],
]);

it('BR-092 recusa quantidade contada ausente, negativa ou que não seja inteira', function (mixed $counted) {
    $item = stockedItem(10);
    asStaff('ALMOXARIFADO');

    postJson(movementsUrl($item), ['type' => 'AJUSTE', 'counted_quantity' => $counted, 'note' => 'Inventário'])
        ->assertUnprocessable()
        ->assertJsonPath('error.details.0.field', 'counted_quantity');
})->with(['ausente' => [null], 'negativa' => [-1], 'decimal' => [2.5], 'texto' => ['dez']]);

it('BR-092 recusa o ajuste igual ao saldo', function () {
    $item = stockedItem(10);
    asStaff('ALMOXARIFADO');

    postJson(movementsUrl($item), ['type' => 'AJUSTE', 'counted_quantity' => 10, 'note' => 'Inventário'])
        ->assertStatus(409)
        ->assertJsonPath('error.code', 'NOTHING_TO_ADJUST')
        ->assertJsonPath('error.message', 'A quantidade contada é igual ao saldo atual. Não há o que ajustar.');

    expect($item->history()->count())->toBe(2);
});

it('BR-093 recusa a saída maior que o saldo, dizendo quanto há', function () {
    $item = stockedItem(25);
    asStaff('ALMOXARIFADO');

    postJson(movementsUrl($item), ['type' => 'SAIDA', 'quantity' => 100])
        ->assertStatus(409)
        ->assertJsonPath('error.code', 'INSUFFICIENT_STOCK')
        ->assertJsonPath('error.message', 'Saldo insuficiente: há 25 em estoque.');

    expect($item->refresh()->quantity)->toBe(25)
        ->and($item->last_movement_at)->not->toBeNull()
        ->and($item->history()->count())->toBe(2);
});

it('BR-093 recusa a entrada que passaria de 999.999 e aceita a que chega ao limite', function () {
    $item = stockedItem(999_990);
    asStaff('ALMOXARIFADO');

    postJson(movementsUrl($item), ['type' => 'ENTRADA', 'quantity' => 10])
        ->assertStatus(409)
        ->assertJsonPath('error.code', 'STOCK_LIMIT_EXCEEDED')
        ->assertJsonPath('error.message', 'O saldo não pode passar de 999.999.');

    postJson(movementsUrl($item), ['type' => 'ENTRADA', 'quantity' => 9])
        ->assertCreated()
        ->assertJsonPath('data.item.quantity', 999_999);
});

it('BR-094 recusa observação com mais de 500 caracteres e aceita com 500', function () {
    $item = stockedItem(10);
    asStaff('ALMOXARIFADO');

    postJson(movementsUrl($item), ['type' => 'ENTRADA', 'quantity' => 1, 'note' => str_repeat('a', 501)])
        ->assertUnprocessable()
        ->assertJsonPath('error.details.0.field', 'note')
        ->assertJsonPath('error.details.0.message', 'A observação pode ter no máximo 500 caracteres.');

    postJson(movementsUrl($item), ['type' => 'ENTRADA', 'quantity' => 1, 'note' => str_repeat('a', 500)])->assertCreated();
});

it('BR-094 exige a observação no ajuste', function (?string $note) {
    $item = stockedItem(10);
    asStaff('ALMOXARIFADO');

    postJson(movementsUrl($item), ['type' => 'AJUSTE', 'counted_quantity' => 8, 'note' => $note])
        ->assertUnprocessable()
        ->assertJsonPath('error.details.0.field', 'note')
        ->assertJsonPath('error.details.0.message', 'Explique o motivo do ajuste.');
})->with(['ausente' => [null], 'vazia' => [''], 'só espaços' => ['   ']]);

it('BR-095 recusa movimentar item inativo', function (array $body) {
    $item = InventoryItem::factory()->inactive()->create();
    asStaff('ALMOXARIFADO');

    postJson(movementsUrl($item), $body)
        ->assertStatus(409)
        ->assertJsonPath('error.code', 'ITEM_INACTIVE')
        ->assertJsonPath('error.message', 'Este item está inativo. Reative-o para movimentar.');

    expect($item->history()->count())->toBe(0);
})->with([
    'entrada' => [['type' => 'ENTRADA', 'quantity' => 1]],
    'saída' => [['type' => 'SAIDA', 'quantity' => 1]],
    'ajuste' => [['type' => 'AJUSTE', 'counted_quantity' => 3, 'note' => 'Inventário']],
]);

it('recusa tipo de movimentação que a rota não registra', function (mixed $type) {
    $item = stockedItem(10);
    asStaff('ALMOXARIFADO');

    postJson(movementsUrl($item), ['type' => $type, 'quantity' => 1])
        ->assertUnprocessable()
        ->assertJsonPath('error.details.0.field', 'type');
})->with(['ausente' => [null], 'saldo inicial' => ['SALDO_INICIAL'], 'cadastro' => ['CADASTRO'], 'inventado' => ['TRANSFERENCIA']]);

it('BR-091 mantém o saldo igual à soma do histórico depois de 30 movimentações', function () {
    $item = stockedItem(20);
    asStaff('ALMOXARIFADO');
    $balance = 20;

    foreach (range(1, 30) as $step) {
        [$body, $balance] = match ($step % 3) {
            0 => [['type' => 'AJUSTE', 'counted_quantity' => $balance + 2, 'note' => 'Contagem'], $balance + 2],
            1 => [['type' => 'ENTRADA', 'quantity' => $step], $balance + $step],
            default => [['type' => 'SAIDA', 'quantity' => 5], $balance - 5],
        };

        postJson(movementsUrl($item), $body)->assertCreated()->assertJsonPath('data.item.quantity', $balance);
    }

    $entries = InventoryHistoryEntry::query()->where('item_id', $item->getKey())->whereNotNull('quantity_delta')->orderBy('id')->get();

    expect($item->refresh()->quantity)->toBe($balance)
        ->and(movementSum($item))->toBe($balance)
        ->and($entries)->toHaveCount(31)
        ->and($entries->every(fn (InventoryHistoryEntry $entry) => $entry->balance_after === $entry->balance_before + $entry->quantity_delta))->toBeTrue();
});

it('responde 404 para item que não existe', function () {
    asStaff('ALMOXARIFADO');

    postJson('/api/admin/inventory/items/999999/movements', ['type' => 'ENTRADA', 'quantity' => 1])
        ->assertNotFound()
        ->assertJsonPath('error.code', 'NOT_FOUND');
});
