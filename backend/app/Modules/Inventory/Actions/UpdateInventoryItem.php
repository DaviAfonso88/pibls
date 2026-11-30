<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Actions;

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Enums\InventoryHistoryKind;
use App\Modules\Inventory\Enums\InventoryItemKind;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Support\ItemChanges;
use App\Modules\Platform\Audit\AuditAction;
use App\Modules\Platform\Audit\AuditLogger;
use App\Shared\Http\BusinessRuleException;
use Illuminate\Support\Facades\DB;

/**
 * Altera os dados de um item (CAP-21), nunca a quantidade (BR-091). Só os campos enviados mudam, sobre a linha travada e
 * a versão que a pessoa leu (BR-097). Sem nenhuma diferença, nada é gravado.
 */
final class UpdateInventoryItem
{
    public function __construct(
        private readonly EnsureItemNameIsFree $ensureNameIsFree,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * @param  array<string, mixed>  $changes  qualquer um dos `ItemChanges::FIELDS`, com os enums como objetos
     */
    public function __invoke(InventoryItem $item, array $changes, int $version, User $actor): InventoryItem
    {
        $id = (int) $item->getKey();
        $name = (string) ($changes['name'] ?? $item->name);

        return $this->ensureNameIsFree->guard($name, $id, fn (): InventoryItem => DB::transaction(
            function () use ($id, $changes, $version, $actor): InventoryItem {
                $item = InventoryItem::query()->lockForUpdate()->findOrFail($id);

                if ($item->version !== $version) {
                    throw new BusinessRuleException('EDIT_CONFLICT', __('business.BR-097'));
                }

                $before = ItemChanges::snapshot($item);
                $item->fill(array_intersect_key($changes, array_flip(ItemChanges::FIELDS)));

                // BR-100: virou material de consumo, o estado de conservação deixa de existir
                if ($item->kind === InventoryItemKind::Consumo) {
                    $item->conservation_state = null;
                }

                $after = ItemChanges::snapshot($item);
                $diff = ItemChanges::between($before, $after);

                if ($diff === []) {
                    return $item;
                }

                if (array_key_exists('name', $diff)) {
                    ($this->ensureNameIsFree)($item->name, $id);
                    $item->name_normalized = EnsureItemNameIsFree::normalize($item->name);
                }

                $item->version++;
                $item->updated_by = (int) $actor->getKey();
                $item->save();

                $item->history()->create([
                    'kind' => InventoryHistoryKind::Alteracao,
                    'changes' => $diff,
                    'actor_user_id' => $actor->getKey(),
                ]);

                $fields = array_keys($diff);

                $this->audit->record(AuditAction::InventoryItemUpdated, 'inventory_item', $id, [
                    'fields' => $fields,
                    'before' => ItemChanges::forAudit(array_intersect_key($before, $diff)),
                    'after' => ItemChanges::forAudit(array_intersect_key($after, $diff)),
                ], $actor->getKey());

                return $item;
            },
        ));
    }
}
