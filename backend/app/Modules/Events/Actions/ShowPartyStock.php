<?php

declare(strict_types=1);

namespace App\Modules\Events\Actions;

use App\Modules\Events\Models\Event;
use App\Modules\Events\Models\EventRegistration;
use App\Modules\Events\Models\PartyItem;

/**
 * O estoque da confraternização no painel (ADR-031): de cada item, o total, o que foi escolhido, o que resta, o excedente
 * (total reduzido depois das escolhas) e quem escolheu; a contribuição por Pix do mesmo jeito; as pessoas inscritas e, por
 * inscrição, o que cada uma vai levar. Lê só colunas abertas e a tabela das escolhas: as respostas cifradas não são
 * decifradas aqui.
 */
final class ShowPartyStock
{
    public function __construct(private readonly ReadPartyAvailability $availability) {}

    /**
     * @return array<string, mixed>
     */
    public function __invoke(Event $event): array
    {
        $availability = ($this->availability)($event);
        $config = $event->partyConfig();

        $registrations = EventRegistration::query()
            ->where('event_id', $event->getKey())
            ->with('partyItems:id,name')
            ->orderBy('created_at')
            ->orderBy('id')
            ->get(['id', 'participant_name', 'phone', 'party_people', 'party_pix_cents', 'created_at']);

        $choices = [];
        $people = [];
        $pixChoices = [];

        foreach ($registrations as $registration) {
            $person = [
                'registration_id' => $registration->id,
                'name' => (string) $registration->participant_name,
                'phone' => $registration->phone,
            ];

            $items = [];
            foreach ($registration->partyItems as $item) {
                /** @var PartyItem $item */
                $quantity = (int) $item->getRelationValue('pivot')?->getAttribute('quantity');
                $choices[$item->id][] = [...$person, 'quantity' => $quantity];
                $items[] = ['id' => $item->id, 'name' => $item->name, 'quantity' => $quantity];
            }

            if ($registration->party_pix_cents !== null) {
                $pixChoices[] = [...$person, 'quantity' => 1, 'pix_cents' => $registration->party_pix_cents];
            }

            $people[] = [
                ...$person,
                'people' => $registration->party_people ?? 1,
                'items' => $items,
                'pix_cents' => $registration->party_pix_cents,
            ];
        }

        $items = array_map(fn (array $item): array => [
            'id' => $item['id'],
            'name' => $item['name'],
            'category' => $item['category']->value,
            'quantity' => $item['quantity'],
            'used' => $item['used'],
            'remaining' => $item['remaining'],
            'excess' => max(0, $item['used'] - $item['quantity']),
            'choices' => $choices[$item['id']] ?? [],
        ], $availability->items);

        $pixUsed = count($pixChoices);

        return [
            'items' => $items,
            'pix' => [
                'enabled' => $config->acceptsPix,
                'amount_cents' => $config->pixAmountCents,
                'per_person' => $config->pixPerPerson,
                'slots' => $availability->pixSlots,
                'used' => $pixUsed,
                'remaining' => $availability->pixLeft(),
                'excess' => max(0, $pixUsed - $availability->pixSlots),
                'choices' => $pixChoices,
            ],
            'people' => [
                'count' => $availability->people,
                'limit' => $availability->maxPeople,
                'registrations' => $availability->registrations,
            ],
            'registrations' => $people,
        ];
    }
}
