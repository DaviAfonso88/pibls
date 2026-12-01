<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Models\InventoryHistoryEntry;
use App\Modules\Inventory\Models\InventoryItem;
use Illuminate\Pagination\LengthAwarePaginator;

/**
 * O histórico de um item (CAP-21; FR-018 a FR-020): cadastro, alterações e movimentações, da mais recente para a mais
 * antiga, com quem fez. A ordem é a de gravação (`id`), que não empata como a data.
 */
final class ListItemHistory
{
    public const DEFAULT_PER_PAGE = 25;

    /**
     * @return LengthAwarePaginator<int, InventoryHistoryEntry>
     */
    public function __invoke(InventoryItem $item, int $page, int $perPage): LengthAwarePaginator
    {
        return InventoryHistoryEntry::query()
            ->where('item_id', $item->getKey())
            ->with('actor:id,name,is_active')
            ->orderByDesc('id')
            ->paginate(perPage: $perPage, page: $page);
    }
}
