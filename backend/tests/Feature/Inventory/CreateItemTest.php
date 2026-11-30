<?php

declare(strict_types=1);

use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Platform\Models\AuditLog;
use Illuminate\Support\Facades\DB;

use function Pest\Laravel\postJson;

/*
| `POST /api/admin/inventory/items` (spec 002, US1): cadastro com saldo inicial. BR-090, BR-091 e BR-100.
*/

/** @return array<string, mixed> */
function newItemFields(array $overrides = []): array
{
    return [
        'name' => 'Copo Plástico 200 ml',
        'category' => 'DESCARTAVEIS',
        'kind' => 'CONSUMO',
        'unit' => 'PACOTE',
        'initial_quantity' => 30,
        ...$overrides,
    ];
}

it('cadastra o item com o saldo inicial, o histórico e a autoria', function () {
    $actor = asStaff('ALMOXARIFADO');

    $response = postJson('/api/admin/inventory/items', newItemFields([
        'name' => '  Copo   Plástico 200 ml ',
        'location' => 'Despensa da cozinha',
        'minimum_quantity' => 10,
        'notes' => 'Comprar em fardo',
    ]));

    $response->assertCreated()
        ->assertJsonPath('data.name', 'Copo Plástico 200 ml')
        ->assertJsonPath('data.quantity', 30)
        ->assertJsonPath('data.minimum_quantity', 10)
        ->assertJsonPath('data.location', 'Despensa da cozinha')
        ->assertJsonPath('data.is_active', true)
        ->assertJsonPath('data.needs_restock', false)
        ->assertJsonPath('data.version', 1)
        ->assertJsonPath('data.conservation_state', null)
        ->assertJsonPath('data.created_by', ['id' => $actor->getKey(), 'name' => $actor->name, 'is_active' => true])
        ->assertJsonPath('data.updated_by.id', $actor->getKey());

    $item = InventoryItem::query()->findOrFail($response->json('data.id'));
    $history = $item->history()->orderBy('id')->get();

    expect($item->name_normalized)->toBe('copo plastico 200 ml')
        ->and($item->created_by)->toBe($actor->getKey())
        ->and($item->updated_by)->toBe($actor->getKey())
        ->and($item->last_movement_at)->not->toBeNull()
        ->and($history->map->kind->map->value->all())->toBe(['CADASTRO', 'SALDO_INICIAL'])
        ->and($history[0]->changes['name'])->toEqual(['before' => null, 'after' => 'Copo Plástico 200 ml'])
        ->and($history[0]->changes['minimum_quantity'])->toEqual(['before' => null, 'after' => 10])
        ->and($history[0]->changes)->not->toHaveKey('conservation_state')
        ->and($history[0]->quantity_delta)->toBeNull()
        ->and([$history[1]->quantity_delta, $history[1]->balance_before, $history[1]->balance_after])->toBe([30, 0, 30])
        ->and($history->pluck('actor_user_id')->unique()->all())->toBe([$actor->getKey()]);

    $audit = AuditLog::query()->where('action', 'inventory_item.created')->sole();

    expect($audit->actor_user_id)->toBe($actor->getKey())
        ->and($audit->resource_type)->toBe('inventory_item')
        ->and($audit->resource_id)->toBe((string) $item->getKey())
        ->and($audit->changes['after']['label'])->toBe('Copo Plástico 200 ml')
        ->and($audit->changes['after'])->not->toHaveKeys(['name', 'notes']);
});

it('BR-091 com quantidade inicial zero grava só o cadastro, e o saldo é a soma do histórico', function (int $initial, array $kinds) {
    asStaff('ALMOXARIFADO');

    $id = postJson('/api/admin/inventory/items', newItemFields(['initial_quantity' => $initial]))->assertCreated()->json('data.id');
    $item = InventoryItem::query()->findOrFail($id);

    expect($item->history()->orderBy('id')->get()->map->kind->map->value->all())->toBe($kinds)
        ->and($item->quantity)->toBe($initial)
        ->and((int) DB::table('inventory_history')->where('item_id', $id)->sum('quantity_delta'))->toBe($initial)
        ->and($item->last_movement_at === null)->toBe($initial === 0);
})->with([
    'zero' => [0, ['CADASTRO']],
    'um' => [1, ['CADASTRO', 'SALDO_INICIAL']],
    'o limite' => [999_999, ['CADASTRO', 'SALDO_INICIAL']],
]);

it('BR-090 recusa nome que só difere em caixa, acento ou espaço', function (string $name) {
    InventoryItem::factory()->create(['name' => 'Copo Plástico 200 ml']);
    asStaff('ALMOXARIFADO');

    postJson('/api/admin/inventory/items', newItemFields(['name' => $name]))
        ->assertStatus(409)
        ->assertJsonPath('error.code', 'DUPLICATE_ITEM_NAME')
        ->assertJsonPath('error.message', 'Já existe um item com este nome.')
        ->assertJsonPath('error.details', []);

    expect(InventoryItem::query()->count())->toBe(1)
        ->and(AuditLog::query()->where('action', 'inventory_item.created')->count())->toBe(0);
})->with(['copo plastico 200 ml', 'COPO PLÁSTICO 200 ML', 'Copo   plástico 200 ml ']);

it('BR-090 diz quando o item com o mesmo nome está inativo', function () {
    InventoryItem::factory()->inactive()->create(['name' => 'Copo Plástico 200 ml']);
    asStaff('ALMOXARIFADO');
    $message = 'Já existe um item inativo com este nome. Reative-o em vez de cadastrar outro.';

    postJson('/api/admin/inventory/items', newItemFields())
        ->assertStatus(409)
        ->assertJsonPath('error.code', 'DUPLICATE_ITEM_NAME')
        ->assertJsonPath('error.message', $message)
        ->assertJsonPath('error.details', [['field' => 'name', 'code' => 'ITEM_INACTIVE', 'message' => $message]]);
});

it('BR-100 guarda o estado de conservação do patrimônio', function () {
    asStaff('ALMOXARIFADO');

    postJson('/api/admin/inventory/items', newItemFields([
        'name' => 'Cadeira plástica', 'category' => 'MOBILIARIO', 'kind' => 'PATRIMONIO', 'unit' => 'UNIDADE',
        'conservation_state' => 'BOM',
    ]))->assertCreated()->assertJsonPath('data.conservation_state', 'BOM');
});

it('BR-100 recusa estado de conservação em material de consumo', function () {
    asStaff('ALMOXARIFADO');

    postJson('/api/admin/inventory/items', newItemFields(['conservation_state' => 'BOM']))
        ->assertStatus(422)
        ->assertFieldError('conservation_state', 'O estado de conservação vale só para patrimônio.');

    expect(InventoryItem::query()->count())->toBe(0);
});

it('recusa campo inválido com 422', function (string $field, mixed $value) {
    asStaff('ALMOXARIFADO');

    postJson('/api/admin/inventory/items', newItemFields([$field => $value]))
        ->assertStatus(422)
        ->assertJsonPath('error.code', 'VALIDATION_ERROR')
        ->assertFieldErrors([$field]);

    expect(InventoryItem::query()->count())->toBe(0);
})->with([
    'nome vazio' => ['name', '   '],
    'nome curto' => ['name', 'a'],
    'nome longo' => ['name', str_repeat('a', 121)],
    'nome que não é texto' => ['name', ['x']],
    'categoria desconhecida' => ['category', 'COMIDA'],
    'sem categoria' => ['category', null],
    'tipo desconhecido' => ['kind', 'EMPRESTIMO'],
    'unidade desconhecida' => ['unit', 'LITRO'],
    'local longo' => ['location', str_repeat('a', 121)],
    'mínimo negativo' => ['minimum_quantity', -1],
    'mínimo acima do limite' => ['minimum_quantity', 1_000_000],
    'mínimo fracionado' => ['minimum_quantity', 1.5],
    'estado desconhecido' => ['conservation_state', 'PESSIMO'],
    'observações longas' => ['notes', str_repeat('a', 1001)],
    'sem quantidade inicial' => ['initial_quantity', null],
    'quantidade negativa' => ['initial_quantity', -1],
    'quantidade acima do limite' => ['initial_quantity', 1_000_000],
    'quantidade fracionada' => ['initial_quantity', 2.5],
]);

it('guarda nulo no que veio vazio', function () {
    asStaff('ALMOXARIFADO');

    postJson('/api/admin/inventory/items', newItemFields(['location' => '', 'minimum_quantity' => '', 'notes' => '  ']))
        ->assertCreated()
        ->assertJsonPath('data.location', null)
        ->assertJsonPath('data.minimum_quantity', null)
        ->assertJsonPath('data.notes', null);
});

it('não deixa o dado do item parecido com telefone derrubar a auditoria', function () {
    asStaff('ALMOXARIFADO');

    postJson('/api/admin/inventory/items', newItemFields(['name' => 'Toner 31999998888', 'location' => 'Sala 31999998888']))
        ->assertCreated()
        ->assertJsonPath('data.name', 'Toner 31999998888');
});
