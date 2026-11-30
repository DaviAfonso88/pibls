<?php

declare(strict_types=1);

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Platform\Models\AuditLog;
use Illuminate\Support\Carbon;
use Illuminate\Testing\TestResponse;

use function Pest\Laravel\getJson;
use function Pest\Laravel\patchJson;

/*
| `PATCH /api/admin/inventory/items/{id}` e `GET` do item (spec 002, US1). BR-090, BR-097 e BR-100.
*/

afterEach(fn () => Carbon::setTestNow());

/** @param  array<string, mixed>  $overrides */
function storedItem(array $overrides = []): InventoryItem
{
    return InventoryItem::factory()->withInitialBalance(8)->create([
        'name' => 'Detergente',
        'category' => 'LIMPEZA_HIGIENE',
        'kind' => 'CONSUMO',
        'unit' => 'FRASCO',
        'location' => 'Cantina',
        ...$overrides,
    ]);
}

function patchItem(InventoryItem $item, array $changes): TestResponse
{
    return patchJson("/api/admin/inventory/items/{$item->getKey()}", $changes);
}

function historyKinds(InventoryItem $item): array
{
    return $item->history()->orderBy('id')->get()->map->kind->map->value->all();
}

it('muda só o que veio, grava a alteração com os campos alterados e sobe a versão', function () {
    Carbon::setTestNow('2026-12-01 10:00:00');
    $item = storedItem(['minimum_quantity' => 2]);
    Carbon::setTestNow('2026-12-02 10:00:00');
    $actor = asStaff('ALMOXARIFADO');

    patchItem($item, ['version' => 1, 'location' => 'Almoxarifado', 'minimum_quantity' => 2])
        ->assertOk()
        ->assertJsonPath('data.location', 'Almoxarifado')
        ->assertJsonPath('data.name', 'Detergente')
        ->assertJsonPath('data.quantity', 8)
        ->assertJsonPath('data.version', 2)
        ->assertJsonPath('data.updated_by.id', $actor->getKey())
        ->assertJsonPath('data.created_by.id', $item->created_by)
        ->assertJsonPath('data.updated_at', '2026-12-02T10:00:00Z');

    $entry = $item->history()->latest('id')->firstOrFail();

    expect($entry->kind->value)->toBe('ALTERACAO')
        ->and($entry->changes)->toEqual(['location' => ['before' => 'Cantina', 'after' => 'Almoxarifado']])
        ->and($entry->actor_user_id)->toBe($actor->getKey())
        ->and([$entry->quantity_delta, $entry->balance_before, $entry->balance_after, $entry->note])->toBe([null, null, null, null]);

    $audit = AuditLog::query()->where('action', 'inventory_item.updated')->sole();

    expect($audit->changes['fields'])->toBe(['location'])
        ->and($audit->changes['before']['location'])->toBe('Cantina')
        ->and($audit->changes['after']['location'])->toBe('Almoxarifado');
});

it('a auditoria da alteração traz o nome como label e deixa as observações de fora', function () {
    $item = storedItem();
    asStaff('ALMOXARIFADO');

    patchItem($item, ['version' => 1, 'name' => 'Detergente neutro', 'notes' => 'Guardar longe do sol'])->assertOk();

    $audit = AuditLog::query()->where('action', 'inventory_item.updated')->sole();

    expect($audit->changes['fields'])->toBe(['name', 'notes'])
        ->and($audit->changes['before'])->toBe(['label' => 'Detergente'])
        ->and($audit->changes['after'])->toBe(['label' => 'Detergente neutro'])
        ->and($item->history()->latest('id')->firstOrFail()->changes['notes']['after'])->toBe('Guardar longe do sol');
});

it('sem nenhuma mudança não grava ocorrência nem sobe a versão', function () {
    $item = storedItem();
    asStaff('ALMOXARIFADO');

    patchItem($item, ['version' => 1, 'name' => 'Detergente', 'location' => 'Cantina', 'notes' => ''])
        ->assertOk()
        ->assertJsonPath('data.version', 1)
        ->assertJsonPath('data.updated_by.id', $item->updated_by);

    expect(historyKinds($item))->toBe(['CADASTRO', 'SALDO_INICIAL'])
        ->and(AuditLog::query()->where('action', 'inventory_item.updated')->count())->toBe(0);
});

it('BR-097 recusa a alteração feita sobre uma versão antiga, sem gravar nada', function () {
    $item = storedItem();
    asStaff('ALMOXARIFADO');
    patchItem($item, ['version' => 1, 'location' => 'Depósito 1'])->assertOk();

    patchItem($item, ['version' => 1, 'location' => 'Depósito 2'])
        ->assertStatus(409)
        ->assertJsonPath('error.code', 'EDIT_CONFLICT')
        ->assertJsonPath('error.message', 'Este item foi alterado por outra pessoa enquanto você editava. Recarregue para ver a versão atual.');

    expect($item->refresh()->location)->toBe('Depósito 1')
        ->and($item->version)->toBe(2)
        ->and(historyKinds($item))->toBe(['CADASTRO', 'SALDO_INICIAL', 'ALTERACAO']);
});

it('BR-091 a quantidade não muda pela edição', function (string $field) {
    $item = storedItem();
    asStaff('ALMOXARIFADO');

    patchItem($item, ['version' => 1, $field => 100])->assertStatus(422)->assertFieldErrors([$field]);

    expect($item->refresh()->quantity)->toBe(8);
})->with(['quantity', 'initial_quantity']);

it('exige a versão e valida os campos enviados', function (array $changes, string $field) {
    $item = storedItem();
    asStaff('ALMOXARIFADO');

    patchItem($item, $changes)->assertStatus(422)->assertFieldErrors([$field]);

    expect($item->refresh()->version)->toBe(1);
})->with([
    'sem versão' => [['location' => 'x'], 'version'],
    'versão zero' => [['version' => 0], 'version'],
    'nome vazio' => [['version' => 1, 'name' => ''], 'name'],
    'categoria nula' => [['version' => 1, 'category' => null], 'category'],
    'tipo nulo' => [['version' => 1, 'kind' => null], 'kind'],
    'unidade desconhecida' => [['version' => 1, 'unit' => 'LITRO'], 'unit'],
    'mínimo negativo' => [['version' => 1, 'minimum_quantity' => -1], 'minimum_quantity'],
]);

it('BR-100 recusa estado de conservação num item que é (ou vira) material de consumo', function (array $changes, string $kind) {
    $item = storedItem(['kind' => $kind]);
    asStaff('ALMOXARIFADO');

    patchItem($item, ['version' => 1, 'conservation_state' => 'BOM', ...$changes])
        ->assertStatus(422)
        ->assertFieldError('conservation_state', 'O estado de conservação vale só para patrimônio.');
})->with([
    'item de consumo' => [[], 'CONSUMO'],
    'patrimônio virando consumo' => [['kind' => 'CONSUMO'], 'PATRIMONIO'],
]);

it('BR-100 apaga o estado de conservação quando o patrimônio vira consumo, e o histórico guarda o valor anterior', function () {
    $item = storedItem(['kind' => 'PATRIMONIO', 'conservation_state' => 'REGULAR']);
    asStaff('ALMOXARIFADO');

    patchItem($item, ['version' => 1, 'kind' => 'CONSUMO'])->assertOk()->assertJsonPath('data.conservation_state', null);

    // O MySQL reordena as chaves do JSON
    expect($item->history()->latest('id')->firstOrFail()->changes)->toEqual([
        'kind' => ['before' => 'PATRIMONIO', 'after' => 'CONSUMO'],
        'conservation_state' => ['before' => 'REGULAR', 'after' => null],
    ]);
});

it('BR-090 recusa renomear para o nome de outro item, mas aceita mudar só a grafia do próprio', function () {
    InventoryItem::factory()->create(['name' => 'Água Sanitária']);
    $item = storedItem();
    asStaff('ALMOXARIFADO');

    patchItem($item, ['version' => 1, 'name' => 'agua sanitaria'])
        ->assertStatus(409)
        ->assertJsonPath('error.code', 'DUPLICATE_ITEM_NAME');

    patchItem($item, ['version' => 1, 'name' => 'DETERGENTE'])->assertOk()->assertJsonPath('data.name', 'DETERGENTE');
});

it('corrige os dados de um item inativo sem reativá-lo', function () {
    $item = InventoryItem::factory()->inactive()->create();
    asStaff('ALMOXARIFADO');

    patchItem($item, ['version' => 1, 'location' => 'Depósito 2'])->assertOk()->assertJsonPath('data.is_active', false);
});

it('mostra o item com a autoria, também de quem foi desativado', function () {
    $author = User::factory()->create(['is_active' => false]);
    $item = storedItem(['created_by' => $author->getKey()]);
    asStaffWith(['estoque.read']);

    getJson("/api/admin/inventory/items/{$item->getKey()}")
        ->assertOk()
        ->assertJsonPath('data.created_by', ['id' => $author->getKey(), 'name' => $author->name, 'is_active' => false])
        ->assertJsonPath('data.name', 'Detergente')
        ->assertJsonPath('data.quantity', 8)
        ->assertJsonStructure(['data' => ['last_movement_at', 'created_at', 'updated_at', 'version', 'notes', 'needs_restock']]);
});

it('responde 404 para item que não existe', function () {
    asStaff('ALMOXARIFADO');

    getJson('/api/admin/inventory/items/999999')->assertNotFound()->assertJsonPath('error.code', 'NOT_FOUND');
    patchJson('/api/admin/inventory/items/999999', ['version' => 1])->assertNotFound();
});
