<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Actions;

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Enums\ConservationState;
use App\Modules\Inventory\Enums\InventoryCategory;
use App\Modules\Inventory\Enums\InventoryHistoryKind;
use App\Modules\Inventory\Enums\InventoryItemKind;
use App\Modules\Inventory\Enums\InventoryUnit;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Support\ItemChanges;
use App\Modules\Platform\Audit\AuditAction;
use App\Modules\Platform\Audit\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Cadastra um item (CAP-21). O item, a ocorrência `CADASTRO`, o `SALDO_INICIAL` (quando há quantidade, BR-091) e a
 * auditoria são gravados juntos.
 */
final class CreateInventoryItem
{
    public function __construct(
        private readonly EnsureItemNameIsFree $ensureNameIsFree,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * @param  array{name: string, category: InventoryCategory, kind: InventoryItemKind, unit: InventoryUnit, location: string|null, minimum_quantity: int|null, conservation_state: ConservationState|null, notes: string|null}  $data
     */
    public function __invoke(array $data, int $initialQuantity, User $actor): InventoryItem
    {
        ($this->ensureNameIsFree)($data['name']);

        return $this->ensureNameIsFree->guard($data['name'], null, fn (): InventoryItem => DB::transaction(
            function () use ($data, $initialQuantity, $actor): InventoryItem {
                $item = InventoryItem::query()->create([
                    ...$data,
                    'name_normalized' => EnsureItemNameIsFree::normalize($data['name']),
                    // BR-100: o estado de conservação só existe em patrimônio
                    'conservation_state' => $data['kind'] === InventoryItemKind::Patrimonio ? $data['conservation_state'] : null,
                    'quantity' => $initialQuantity,
                    'last_movement_at' => $initialQuantity > 0 ? now() : null,
                    'created_by' => $actor->getKey(),
                    'updated_by' => $actor->getKey(),
                ]);

                $values = ItemChanges::snapshot($item);
                $filled = array_filter($values, fn (int|string|null $value) => $value !== null);

                $item->history()->create([
                    'kind' => InventoryHistoryKind::Cadastro,
                    'changes' => ItemChanges::between([], $filled),
                    'actor_user_id' => $actor->getKey(),
                ]);

                if ($initialQuantity > 0) {
                    $item->history()->create([
                        'kind' => InventoryHistoryKind::SaldoInicial,
                        'quantity_delta' => $initialQuantity,
                        'balance_before' => 0,
                        'balance_after' => $initialQuantity,
                        'actor_user_id' => $actor->getKey(),
                    ]);
                }

                $this->audit->record(
                    AuditAction::InventoryItemCreated,
                    'inventory_item',
                    $item->getKey(),
                    ['after' => [...ItemChanges::forAudit($filled), 'quantity' => $initialQuantity]],
                    $actor->getKey(),
                );

                return $item;
            },
        ));
    }
}
