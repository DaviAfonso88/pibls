<?php

declare(strict_types=1);

namespace App\Modules\Events\Actions;

use App\Modules\Events\Models\Event;
use App\Modules\Events\Models\PartyItem;
use App\Modules\Events\ValueObjects\PartyAvailability;
use App\Modules\Platform\Audit\AuditAction;
use App\Modules\Platform\Audit\AuditLogger;
use App\Shared\Http\BusinessRuleException;
use Illuminate\Support\Facades\DB;

/**
 * "Reabastecer" um item da confraternização (ADR-031; BR-106): acrescenta unidades ao total ou retira as que ninguém
 * escolheu. O que resta continua sendo o total menos as escolhas, então a baixa pelas inscrições segue automática.
 *
 * Trava a linha do evento, a mesma trava das inscrições: uma inscrição que acabou de entrar já conta na conferência.
 * A auditoria leva o item e os totais, nunca quem escolheu.
 */
final class AdjustPartyStock
{
    public const MAX_UNITS = 999;

    public function __construct(
        private readonly ReadPartyAvailability $availability,
        private readonly AuditLogger $audit,
    ) {}

    /** @return array{id: int, name: string, quantity: int, used: int, remaining: int} */
    public function __invoke(Event $event, PartyItem $item, bool $remove, int $units): array
    {
        return DB::transaction(function () use ($event, $item, $remove, $units): array {
            $locked = Event::query()->whereKey($event->getKey())->lockForUpdate()->firstOrFail();
            $item = PartyItem::query()->whereKey($item->getKey())->where('event_id', $locked->getKey())->firstOrFail();

            $line = $this->line(($this->availability)($locked), $item->id);
            $free = $line['remaining'];

            if ($remove && $units > $free) {
                $message = $free === 0
                    ? (string) __('business.BR-106.1')
                    : (string) preg_replace('/\\bN\\b/', (string) $free, (string) __('business.BR-106.0'));

                throw new BusinessRuleException('PARTY_STOCK_IN_USE', $message, [['field' => 'units', 'message' => $message]]);
            }

            $from = $item->quantity;
            $to = $remove ? $from - $units : min($from + $units, 99999);
            $item->forceFill(['quantity' => $to])->save();
            $locked->touch();

            $this->audit->record(
                $remove ? AuditAction::EventStockRemoved : AuditAction::EventStockAdded,
                'event',
                $locked->getKey(),
                ['item_id' => $item->id, 'item' => $item->name, 'before' => $from, 'after' => $to],
            );

            return [
                'id' => $item->id,
                'name' => $item->name,
                'quantity' => $to,
                'used' => $line['used'],
                'remaining' => max(0, $to - $line['used']),
            ];
        });
    }

    /** @return array{used: int, remaining: int} */
    private function line(PartyAvailability $availability, int $itemId): array
    {
        foreach ($availability->items as $line) {
            if ($line['id'] === $itemId) {
                return ['used' => $line['used'], 'remaining' => $line['remaining']];
            }
        }

        return ['used' => 0, 'remaining' => 0];
    }
}
