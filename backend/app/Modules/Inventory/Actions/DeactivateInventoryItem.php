<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Actions;

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Enums\InventoryHistoryKind;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Support\ItemChanges;
use App\Modules\Platform\Audit\AuditAction;
use App\Modules\Platform\Audit\AuditLogger;
use App\Shared\Http\BusinessRuleException;
use Illuminate\Support\Facades\DB;

/**
 * Tira um item de uso sem apagá-lo (CAP-21, BR-098), só com o saldo zerado (BR-096), conferido sob o bloqueio da linha.
 * Desativar o que já está inativo não grava nada.
 */
final class DeactivateInventoryItem
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function __invoke(InventoryItem $item, User $actor): InventoryItem
    {
        $id = (int) $item->getKey();

        return DB::transaction(function () use ($id, $actor): InventoryItem {
            $item = InventoryItem::query()->lockForUpdate()->findOrFail($id);

            if (! $item->is_active) {
                return $item;
            }

            if ($item->quantity > 0) {
                throw new BusinessRuleException('ITEM_HAS_STOCK', __('business.BR-096'));
            }

            $item->is_active = false;
            $item->version++;
            $item->updated_by = (int) $actor->getKey();
            $item->save();

            $item->history()->create(['kind' => InventoryHistoryKind::Desativacao, 'actor_user_id' => $actor->getKey()]);

            $this->audit->record(
                AuditAction::InventoryItemDeactivated,
                'inventory_item',
                $id,
                ['after' => [...ItemChanges::forAudit(['name' => $item->name]), 'is_active' => false]],
                $actor->getKey(),
            );

            return $item;
        });
    }
}
