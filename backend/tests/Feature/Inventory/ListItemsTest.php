<?php

declare(strict_types=1);

use App\Modules\Inventory\Models\InventoryItem;

use function Pest\Laravel\getJson;

/*
| `GET /api/admin/inventory/items` (spec 002, US1; FR-010, FR-021): lista, busca e filtros.
*/

beforeEach(fn () => asStaffWith(['estoque.read']));

/** @return list<string> os nomes devolvidos, na ordem */
function listedNames(string $query = ''): array
{
    return array_column(getJson("/api/admin/inventory/items{$query}")->assertOk()->json('data'), 'name');
}

function seedCatalog(): void
{
    InventoryItem::factory()->create([
        'name' => 'Papel A4', 'category' => 'ESCRITORIO', 'location' => 'Secretaria', 'quantity' => 4, 'minimum_quantity' => 5,
    ]);
    InventoryItem::factory()->create(['name' => 'Copo Plástico', 'category' => 'DESCARTAVEIS', 'location' => 'Cozinha']);
    InventoryItem::factory()->patrimonio()->create(['name' => 'Cadeira', 'location' => 'Salão social']);
    InventoryItem::factory()->inactive()->create(['name' => 'Bandeja antiga', 'category' => 'COPA_COZINHA', 'location' => 'Depósito']);
    InventoryItem::factory()->create(['name' => 'Álcool 70%', 'category' => 'LIMPEZA_HIGIENE', 'location' => null]);
}

it('lista os ativos em ordem de nome, sem diferenciar acento, com os campos da lista', function () {
    seedCatalog();

    $response = getJson('/api/admin/inventory/items')
        ->assertOk()
        ->assertJsonPath('meta.page', 1)
        ->assertJsonPath('meta.per_page', 25)
        ->assertJsonPath('meta.total', 4)
        ->assertJsonPath('meta.locations', ['Cozinha', 'Depósito', 'Salão social', 'Secretaria']);

    expect(array_column($response->json('data'), 'name'))->toBe(['Álcool 70%', 'Cadeira', 'Copo Plástico', 'Papel A4'])
        ->and(array_keys($response->json('data.3')))->toEqualCanonicalizing([
            'id', 'name', 'category', 'kind', 'unit', 'quantity', 'minimum_quantity', 'location', 'is_active', 'needs_restock',
        ])
        ->and($response->json('data.3.needs_restock'))->toBeTrue()
        ->and($response->json('data.2.needs_restock'))->toBeFalse();
});

it('busca no nome sem diferenciar maiúsculas e acentos', function (string $term, array $names) {
    seedCatalog();

    expect(listedNames('?q='.urlencode($term)))->toBe($names);
})->with([
    'sem acento' => ['copo plastico', ['Copo Plástico']],
    'em caixa alta' => ['PAPEL', ['Papel A4']],
    'com acento a mais' => ['cádeira', ['Cadeira']],
    'pedaço do meio' => ['lcoo', ['Álcool 70%']],
    'o % é texto' => ['70%', ['Álcool 70%']],
    'o _ é texto' => ['_', []],
    'nada' => ['sofá', []],
]);

it('filtra por categoria, tipo, local e situação', function (string $query, array $names) {
    seedCatalog();

    expect(listedNames($query))->toBe($names);
})->with([
    'categoria' => ['?category=DESCARTAVEIS', ['Copo Plástico']],
    'tipo' => ['?kind=PATRIMONIO', ['Cadeira']],
    'local' => ['?location=Secretaria', ['Papel A4']],
    'inativos' => ['?status=inactive', ['Bandeja antiga']],
    'todos' => ['?status=all', ['Álcool 70%', 'Bandeja antiga', 'Cadeira', 'Copo Plástico', 'Papel A4']],
    'busca e filtro juntos' => ['?q=a&kind=CONSUMO&category=ESCRITORIO', ['Papel A4']],
]);

it('pagina de 25 em 25, e aceita até 100', function () {
    InventoryItem::factory()->count(27)->create();

    getJson('/api/admin/inventory/items')->assertOk()->assertJsonCount(25, 'data')->assertJsonPath('meta.last_page', 2);
    getJson('/api/admin/inventory/items?page=2')->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('meta.page', 2);
    getJson('/api/admin/inventory/items?per_page=100')->assertOk()->assertJsonCount(27, 'data');
});

it('recusa filtro inválido com 422', function (string $query, string $field) {
    getJson("/api/admin/inventory/items?{$query}")->assertStatus(422)->assertFieldErrors([$field]);
})->with([
    ['category=COMIDA', 'category'],
    ['kind=X', 'kind'],
    ['status=apagado', 'status'],
    ['per_page=101', 'per_page'],
    ['page=0', 'page'],
    ['q='.str_repeat('a', 121), 'q'],
]);
