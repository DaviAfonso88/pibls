<?php

declare(strict_types=1);

use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Platform\Models\AuditLog;
use Carbon\CarbonImmutable;

use function Pest\Laravel\get;
use function Pest\Laravel\getJson;

/*
| `GET /api/admin/inventory/items/export.csv` (spec 002, US6; FR-024, FR-025): a planilha da lista filtrada.
*/

const INVENTORY_CSV = '/api/admin/inventory/items/export.csv';

const INVENTORY_CSV_HEADER = 'Nome;Categoria;Tipo;Unidade;Quantidade;Estoque mínimo;Local;Estado de conservação;Situação;Última movimentação';

/** @return list<string> as linhas do arquivo, sem o BOM e sem a quebra final */
function exportedLines(string $query = ''): array
{
    $content = get(INVENTORY_CSV.$query)->assertOk()->streamedContent();
    expect($content)->toStartWith("\xEF\xBB\xBF")->and($content)->toEndWith("\r\n");

    return explode("\r\n", substr($content, 3, -2));
}

it('exporta no formato do Excel em português, com as colunas na ordem e os rótulos em pt-BR', function () {
    asStaffWith(['estoque.read']);
    InventoryItem::factory()->create([
        'name' => 'Copo plástico', 'category' => 'DESCARTAVEIS', 'kind' => 'CONSUMO', 'unit' => 'PACOTE',
        'quantity' => 1500, 'minimum_quantity' => 10, 'location' => 'Cozinha; prateleira 2',
        // 11/11 02h30 UTC = 10/11 23h30 em Brasília
        'last_movement_at' => '2026-11-11 02:30:00',
    ]);
    InventoryItem::factory()->patrimonio()->create(['name' => 'Cadeira', 'location' => null]);

    expect(exportedLines())->toBe([
        INVENTORY_CSV_HEADER,
        'Copo plástico;Descartáveis;Material de consumo;Pacote;1500;10;"Cozinha; prateleira 2";;Ativo;10/11/2026 23:30',
        'Cadeira;Mobiliário;Patrimônio;Unidade;0;;;Bom;Ativo;',
    ]);
});

it('manda o arquivo como anexo, com a data de Brasília no nome e sem cache', function () {
    $this->travelTo(CarbonImmutable::parse('2026-11-11 02:30:00', 'UTC'));
    asStaffWith(['estoque.read']);

    $response = get(INVENTORY_CSV)->assertOk()
        ->assertHeader('Content-Type', 'text/csv; charset=UTF-8')
        ->assertHeader('Content-Disposition', 'attachment; filename="almoxarifado-20261110.csv"');

    expect($response->headers->get('Cache-Control'))->toContain('no-store')
        ->and($response->streamedContent())->toBe("\xEF\xBB\xBF".INVENTORY_CSV_HEADER."\r\n");
});

it('aplica os filtros da lista, sem paginar', function () {
    asStaffWith(['estoque.read']);
    // Nomes fixos: os sorteados pela factory poderiam cair na busca
    InventoryItem::factory()->count(30)->sequence(fn ($sequence) => ['name' => "Item {$sequence->index}"])->create(['location' => 'Depósito']);
    InventoryItem::factory()->withInitialBalance(1)->create(['name' => 'Água sanitária', 'minimum_quantity' => 5, 'location' => 'Cozinha']);
    InventoryItem::factory()->inactive()->create(['name' => 'Bandeja antiga']);
    $names = fn (string $query) => array_map(fn (string $line) => explode(';', $line)[0], array_slice(exportedLines($query), 1));

    expect($names(''))->toHaveCount(31)
        ->and($names('?q=agua'))->toBe(['Água sanitária'])
        ->and($names('?location=Cozinha'))->toBe(['Água sanitária'])
        ->and($names('?below_minimum=1'))->toBe(['Água sanitária'])
        ->and($names('?status=inactive'))->toBe(['Bandeja antiga'])
        ->and($names('?status=all'))->toHaveCount(32);
    expect(exportedLines('?status=inactive')[1])->toContain(';Inativo;');
});

it('protege a célula que a planilha executaria como fórmula', function () {
    asStaffWith(['estoque.read']);
    InventoryItem::factory()->create(['name' => '=1+1', 'location' => '@depósito']);

    expect(exportedLines()[1])->toStartWith("'=1+1;")->toContain(";'@depósito;");
});

it('audita a exportação com os filtros e a quantidade, sem o texto buscado', function () {
    $user = asStaffWith(['estoque.read']);
    InventoryItem::factory()->create(['name' => 'Copo plástico', 'category' => 'DESCARTAVEIS', 'location' => 'Sala da Maria']);

    exportedLines('?q=copo&category=DESCARTAVEIS&location=Sala%20da%20Maria');

    $log = AuditLog::query()->where('action', 'inventory.exported')->sole();
    expect($log->actor_user_id)->toBe($user->getKey())
        ->and($log->resource_type)->toBe('inventory_item')
        ->and($log->changes)->toEqual([
            'count' => 1,
            'status' => 'active',
            'category' => 'DESCARTAVEIS',
            'kind' => null,
            'below_minimum' => false,
        ])
        ->and((string) json_encode($log->changes))->not->toContain('copo')->not->toContain('Maria');
});

it('recusa filtro inválido sem gerar arquivo nem auditoria', function () {
    asStaffWith(['estoque.read']);

    getJson(INVENTORY_CSV.'?status=apagados')->assertStatus(422)->assertJsonPath('error.details.0.field', 'status');

    expect(AuditLog::query()->where('action', 'inventory.exported')->count())->toBe(0);
});

it('limita as exportações seguidas', function () {
    asStaffWith(['estoque.read']);

    foreach (range(1, 10) as $_) {
        get(INVENTORY_CSV)->assertOk();
    }

    getJson(INVENTORY_CSV)->assertStatus(429)->assertHeader('Retry-After');
});

it('BR-076 exportar é de quem consulta ou gerencia o estoque', function () {
    asStaffWith(['users.read']);

    getJson(INVENTORY_CSV)->assertForbidden()->assertJsonPath('error.code', 'FORBIDDEN');

    expect(AuditLog::query()->where('action', 'inventory.exported')->count())->toBe(0);
});
