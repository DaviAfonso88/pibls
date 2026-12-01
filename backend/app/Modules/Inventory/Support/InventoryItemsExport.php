<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Support;

use App\Modules\Inventory\Models\InventoryItem;
use App\Shared\Support\CsvLine;
use Generator;
use Illuminate\Database\Eloquent\Builder;

/**
 * A planilha do estoque (FR-024), no formato do `CsvLine` (UTF-8 com BOM e separador `;`), para o inventário anual. Sem
 * itens, só o cabeçalho. As linhas saem por *streaming*, `CHUNK` por vez, na ordem de cadastro.
 */
final class InventoryItemsExport
{
    private const CHUNK = 200;

    private const TIMEZONE = 'America/Sao_Paulo';

    private const HEADERS = [
        'Nome', 'Categoria', 'Tipo', 'Unidade', 'Quantidade', 'Estoque mínimo', 'Local', 'Estado de conservação',
        'Situação', 'Última movimentação',
    ];

    /** @param  Builder<InventoryItem>  $items  os itens filtrados, sem ordenação */
    public function __construct(private readonly Builder $items) {}

    /** `almoxarifado-AAAAMMDD.csv`, com a data de hoje em Brasília. */
    public function filename(): string
    {
        return sprintf('almoxarifado-%s.csv', now(self::TIMEZONE)->format('Ymd'));
    }

    /** @return Generator<int, string> */
    public function lines(): Generator
    {
        yield CsvLine::BOM.CsvLine::of(self::HEADERS);

        foreach ($this->items->lazyById(self::CHUNK) as $item) {
            yield CsvLine::of(self::cells($item));
        }
    }

    /** @return list<string> */
    private static function cells(InventoryItem $item): array
    {
        return [
            $item->name,
            $item->category->label(),
            $item->kind->label(),
            $item->unit->label(),
            (string) $item->quantity,
            (string) $item->minimum_quantity,
            (string) $item->location,
            (string) $item->conservation_state?->label(),
            $item->is_active ? 'Ativo' : 'Inativo',
            (string) $item->last_movement_at?->setTimezone(self::TIMEZONE)->format('d/m/Y H:i'),
        ];
    }
}
