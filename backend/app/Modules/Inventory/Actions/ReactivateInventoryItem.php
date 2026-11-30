<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Actions;

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Enums\InventoryHistoryKind;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Support\ItemChanges;
use App\Modules\Platform\Audit\AuditAction;
use App\Modules\Platform\Audit\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Põe um item inativo de volta em uso (CAP-21). Reativar o que já está ativo não grava nada.
 */
final class ReactivateInventoryItem
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function __invoke(InventoryItem $item, User $actor): InventoryItem
    {
        $id = (int) $item->getKey();

        return DB::transaction(function () use ($id, $actor): InventoryItem {
            $item = InventoryItem::query()->lockForUpdate()->findOrFail($id);

            if ($item->is_active) {
                return $item;
            }

            $item->is_active = true;
            $item->version++;
            $item->updated_by = (int) $actor->getKey();
            $item->save();

            $item->history()->create(['kind' => InventoryHistoryKind::Reativacao, 'actor_user_id' => $actor->getKey()]);

            $this->audit->record(
                AuditAction::InventoryItemReactivated,
                'inventory_item',
                $id,
                ['after' => [...ItemChanges::forAudit(['name' => $item->name]), 'is_active' => true]],
                $actor->getKey(),
            );

            return $item;
        });
    }
}
