<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Actions;

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Enums\InventoryHistoryKind;
use App\Modules\Inventory\Models\InventoryHistoryEntry;
use App\Modules\Inventory\Models\InventoryItem;
use App\Shared\Http\BusinessRuleException;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Registra uma entrada, uma saída ou um ajuste de contagem (CAP-21; BR-091 a BR-095). O saldo é lido e gravado sob o
 * bloqueio da linha do item (`SELECT … FOR UPDATE`), então lançamentos simultâneos não o deixam negativo. A própria
 * linha do histórico é o registro de quem movimentou: não há auditoria à parte.
 */
final class RecordMovement
{
    private const MAX_BALANCE = 999_999;

    /**
     * @param  int  $amount  quantidade que entrou ou saiu; no ajuste, a quantidade contada
     */
    public function __invoke(InventoryItem $item, InventoryHistoryKind $kind, int $amount, ?string $note, User $actor): InventoryHistoryEntry
    {
        $id = (int) $item->getKey();

        return DB::transaction(function () use ($id, $kind, $amount, $note, $actor): InventoryHistoryEntry {
            $item = InventoryItem::query()->lockForUpdate()->findOrFail($id);

            if (! $item->is_active) {
                throw new BusinessRuleException('ITEM_INACTIVE', __('business.BR-095'));
            }

            $before = $item->quantity;
            $delta = match ($kind) {
                InventoryHistoryKind::Entrada => $amount,
                InventoryHistoryKind::Saida => -$amount,
                InventoryHistoryKind::Ajuste => $amount - $before,
                default => throw new InvalidArgumentException("{$kind->value} não é uma movimentação registrada à mão."),
            };
            $after = $before + $delta;

            $this->ensureAllowed($before, $delta, $after);

            $entry = $item->history()->create([
                'kind' => $kind,
                'quantity_delta' => $delta,
                'balance_before' => $before,
                'balance_after' => $after,
                'note' => $note,
                'actor_user_id' => $actor->getKey(),
            ]);

            // "Última alteração por" é dos dados do item: a movimentação não mexe em `updated_at` nem em `updated_by`
            $item->timestamps = false;
            $item->quantity = $after;
            $item->last_movement_at = $entry->created_at;
            $item->save();
            // Sem os carimbos, o Eloquent devolve `created_at` e `updated_at` como texto
            $item->timestamps = true;

            return $entry->setRelation('item', $item)->setRelation('actor', $actor);
        });
    }

    private function ensureAllowed(int $before, int $delta, int $after): void
    {
        if ($delta === 0) {
            throw new BusinessRuleException('NOTHING_TO_ADJUST', __('business.BR-092')[1]);
        }

        if ($after < 0) {
            throw new BusinessRuleException(
                'INSUFFICIENT_STOCK',
                str_replace(' N ', ' '.number_format($before, 0, ',', '.').' ', __('business.BR-093')[0]),
            );
        }

        if ($after > self::MAX_BALANCE) {
            throw new BusinessRuleException('STOCK_LIMIT_EXCEEDED', __('business.BR-093')[1]);
        }
    }
}
