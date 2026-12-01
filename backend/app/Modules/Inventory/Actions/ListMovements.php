<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Actions;

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Enums\InventoryHistoryKind;
use App\Modules\Inventory\Models\InventoryHistoryEntry;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Pagination\LengthAwarePaginator;

/**
 * As movimentações de todos os itens (CAP-21; FR-023), da mais recente para a mais antiga, com o item e quem registrou.
 * É o mesmo histórico dos itens, só com os tipos que mudam a quantidade.
 */
final class ListMovements
{
    public const DEFAULT_PER_PAGE = 25;

    /**
     * @param  array{since: CarbonImmutable|null, until: CarbonImmutable|null, kind: InventoryHistoryKind|null, item_id: int|null, actor_id: int|null}  $filters  `until` não entra no período
     * @return LengthAwarePaginator<int, InventoryHistoryEntry>
     */
    public function __invoke(array $filters, int $page, int $perPage): LengthAwarePaginator
    {
        $query = InventoryHistoryEntry::query()
            ->whereIn('kind', $filters['kind'] === null ? InventoryHistoryKind::movements() : [$filters['kind']]);

        if ($filters['since'] !== null) {
            $query->where('created_at', '>=', $filters['since']);
        }

        if ($filters['until'] !== null) {
            $query->where('created_at', '<', $filters['until']);
        }

        if ($filters['item_id'] !== null) {
            $query->where('item_id', $filters['item_id']);
        }

        if ($filters['actor_id'] !== null) {
            $query->where('actor_user_id', $filters['actor_id']);
        }

        return $query
            ->with(['item:id,name,unit', 'actor:id,name,is_active'])
            ->orderByDesc('id')
            ->paginate(perPage: $perPage, page: $page);
    }

    /** @return Collection<int, User> quem já registrou alguma movimentação, por nome (as opções do filtro) */
    public function actors(): Collection
    {
        return User::query()
            ->whereIn('id', InventoryHistoryEntry::query()
                ->whereIn('kind', InventoryHistoryKind::movements())
                ->select('actor_user_id'))
            ->orderBy('name')
            ->orderBy('id')
            ->get(['id', 'name', 'is_active']);
    }
}
