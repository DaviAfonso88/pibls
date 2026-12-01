<?php

declare(strict_types=1);

use App\Modules\Inventory\Enums\ConservationState;
use App\Modules\Inventory\Enums\InventoryCategory;
use App\Modules\Inventory\Enums\InventoryHistoryKind;
use App\Modules\Inventory\Enums\InventoryItemKind;
use App\Modules\Inventory\Enums\InventoryUnit;

/*
| Os 5 enums do almoxarifado (data-model.md → Enums; T010). Os mesmos valores e rótulos estão em
| `frontend/app/features/inventory/labels.ts`.
*/

it('cada enum tem os valores e os rótulos do modelo de dados, na ordem das listas da tela', function (string $enum, array $expected) {
    $actual = [];
    foreach ($enum::cases() as $case) {
        $actual[$case->value] = $case->label();
    }

    expect($actual)->toBe($expected);
})->with([
    'categorias' => [InventoryCategory::class, [
        'ESCRITORIO' => 'Escritório e papelaria',
        'DESCARTAVEIS' => 'Descartáveis',
        'COPA_COZINHA' => 'Copa e cozinha',
        'LIMPEZA_HIGIENE' => 'Limpeza e higiene',
        'MOBILIARIO' => 'Mobiliário',
        'SOM_VIDEO_ELETRONICOS' => 'Som, vídeo e eletrônicos',
        'DECORACAO_EVENTOS' => 'Decoração e eventos',
        'FERRAMENTAS_MANUTENCAO' => 'Ferramentas e manutenção',
        'OUTROS' => 'Outros',
    ]],
    'unidades' => [InventoryUnit::class, [
        'UNIDADE' => 'Unidade',
        'PACOTE' => 'Pacote',
        'CAIXA' => 'Caixa',
        'RESMA' => 'Resma',
        'ROLO' => 'Rolo',
        'FRASCO' => 'Frasco',
        'GALAO' => 'Galão',
        'FARDO' => 'Fardo',
        'PAR' => 'Par',
        'JOGO' => 'Jogo',
        'KIT' => 'Kit',
    ]],
    'tipos de item' => [InventoryItemKind::class, [
        'CONSUMO' => 'Material de consumo',
        'PATRIMONIO' => 'Patrimônio',
    ]],
    'estado de conservação' => [ConservationState::class, [
        'NOVO' => 'Novo',
        'BOM' => 'Bom',
        'REGULAR' => 'Regular',
        'RUIM' => 'Ruim',
    ]],
    'tipos de ocorrência' => [InventoryHistoryKind::class, [
        'CADASTRO' => 'Cadastro',
        'ALTERACAO' => 'Alteração',
        'DESATIVACAO' => 'Desativação',
        'REATIVACAO' => 'Reativação',
        'SALDO_INICIAL' => 'Saldo inicial',
        'ENTRADA' => 'Entrada',
        'SAIDA' => 'Saída',
        'AJUSTE' => 'Ajuste de contagem',
    ]],
]);

it('separa as movimentações das ocorrências de cadastro', function () {
    $movements = [
        InventoryHistoryKind::SaldoInicial, InventoryHistoryKind::Entrada, InventoryHistoryKind::Saida,
        InventoryHistoryKind::Ajuste,
    ];

    expect(InventoryHistoryKind::movements())->toBe($movements);

    foreach (InventoryHistoryKind::cases() as $kind) {
        expect($kind->isMovement())->toBe(in_array($kind, $movements, true), $kind->value);
    }
});
