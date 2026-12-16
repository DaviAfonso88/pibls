<?php

declare(strict_types=1);

namespace App\Modules\Events\Actions;

use App\Modules\Events\Models\Event;
use App\Modules\Events\Models\EventRegistration;
use App\Modules\Events\Models\PartyItem;
use App\Modules\Events\ValueObjects\PartyAvailability;
use Illuminate\Support\Facades\DB;

/**
 * O estoque de uma confraternização agora (ADR-031; BR-104): três consultas agregadas, sem decifrar respostas. Quem confere
 * vagas para gravar (inscrição, retirada de unidades) chama com a linha do evento já travada, então o que sai daqui vale
 * até o fim da transação.
 */
final class ReadPartyAvailability
{
    public function __invoke(Event $event): PartyAvailability
    {
        $config = $event->partyConfig();
        $eventId = (int) $event->getKey();

        $used = [];
        $rows = DB::table('event_registration_items')
            ->join('event_registrations', 'event_registrations.id', '=', 'event_registration_items.registration_id')
            ->where('event_registrations.event_id', $eventId)
            ->groupBy('event_registration_items.item_id')
            ->selectRaw('event_registration_items.item_id as item_id, sum(event_registration_items.quantity) as used')
            ->get();
        foreach ($rows as $row) {
            $used[(int) $row->item_id] = (int) $row->used;
        }

        $items = $event->partyItems()->get()->map(function (PartyItem $item) use ($used): array {
            $taken = (int) ($used[$item->id] ?? 0);

            return [
                'id' => $item->id,
                'name' => $item->name,
                'category' => $item->category,
                'quantity' => $item->quantity,
                'used' => $taken,
                'remaining' => max(0, $item->quantity - $taken),
            ];
        })->values()->all();

        $totals = EventRegistration::query()
            ->where('event_id', $eventId)
            ->selectRaw('count(*) as registrations, coalesce(sum(coalesce(party_people, 1)), 0) as people, sum(case when party_pix_cents is null then 0 else 1 end) as pix')
            ->toBase()
            ->first();

        return new PartyAvailability(
            $items,
            $config->acceptsPix ? $config->pixSlots : 0,
            (int) ($totals->pix ?? 0),
            (int) ($totals->people ?? 0),
            (int) ($totals->registrations ?? 0),
            $config->maxPeople > 0 ? $config->maxPeople : null,
        );
    }
}
