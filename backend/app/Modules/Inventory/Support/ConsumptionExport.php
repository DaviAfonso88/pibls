<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Support;

use App\Shared\Support\CsvLine;
use Generator;

/**
 * A planilha do relatório de consumo (FR-027), no formato do `CsvLine`: uma linha por item, uma coluna por mês do
 * período e o total. Sem consumo, só o cabeçalho.
 */
final class ConsumptionExport
{
    /** @param  list<ConsumptionRow>  $rows */
    public function __construct(
        private readonly ConsumptionPeriod $period,
        private readonly array $rows,
    ) {}

    /** `consumo-almoxarifado-2026.csv` no ano inteiro; com meses escolhidos, `…-2026-10_11.csv`. */
    public function filename(): string
    {
        $months = $this->period->wholeYear
            ? ''
            : '-'.implode('_', array_map(fn (int $month): string => sprintf('%02d', $month), $this->period->months));

        return sprintf('consumo-almoxarifado-%d%s.csv', $this->period->year, $months);
    }

    /** @return Generator<int, string> */
    public function lines(): Generator
    {
        yield CsvLine::BOM.CsvLine::of([
            'Item', 'Categoria', 'Tipo', 'Unidade',
            ...array_map(
                fn (int $month): string => ConsumptionPeriod::monthName($month).'/'.$this->period->year,
                $this->period->months,
            ),
            'Total usado', 'Saídas registradas',
        ]);

        foreach ($this->rows as $row) {
            yield CsvLine::of([
                $row->item->name,
                $row->item->category->label(),
                $row->item->kind->label(),
                $row->item->unit->label(),
                ...array_map(strval(...), array_values($row->byMonth)),
                (string) $row->total(),
                (string) $row->withdrawals,
            ]);
        }
    }
}
