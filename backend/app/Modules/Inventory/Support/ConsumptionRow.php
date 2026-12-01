<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Support;

use App\Modules\Inventory\Models\InventoryItem;

/** Uma linha do relatório de consumo: o item, o que se usou em cada mês pedido e em quantas saídas. */
final readonly class ConsumptionRow
{
    /** @param  array<int, int>  $byMonth  quantidade usada por mês (1 a 12), em todos os meses do período */
    public function __construct(
        public InventoryItem $item,
        public array $byMonth,
        public int $withdrawals,
    ) {}

    public function total(): int
    {
        return array_sum($this->byMonth);
    }
}
