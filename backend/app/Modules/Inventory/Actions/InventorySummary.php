<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Models\InventoryItem;

/**
 * Os números do almoxarifado no início do painel (CAP-21; FR-022): quantos itens precisam de reposição (BR-099).
 */
final class InventorySummary
{
    /**
     * @return array{below_minimum_count: int}
     */
    public function __invoke(): array
    {
        return ['below_minimum_count' => InventoryItem::query()->needingRestock()->count()];
    }
}
