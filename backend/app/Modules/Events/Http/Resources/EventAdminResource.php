<?php

declare(strict_types=1);

namespace App\Modules\Events\Http\Resources;

use App\Modules\Events\Models\Event;
use Illuminate\Http\Request;

/**
 * `EventAdmin` (contracts/openapi.yaml): o detalhe mais o que só o painel precisa (publicação, vagas e prazo gravados, total
 * de inscritos e quem alterou por último). Na confraternização, as regras gravadas e os itens com o total e quantas unidades
 * já foram escolhidas (para o editor avisar que o item escolhido não sai da lista, BR-107).
 *
 * @mixin Event
 */
final class EventAdminResource extends EventDetailResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $base = parent::toArray($request);
        $availability = $this->isParty() ? $this->partyAvailability() : null;

        return [
            ...$base,
            'party_config' => $availability === null ? null : $this->partyConfig()->toArray(),
            'party_items' => $availability === null ? null : array_map(fn (array $item): array => [
                'id' => $item['id'],
                'name' => $item['name'],
                'category' => $item['category']->value,
                'quantity' => $item['quantity'],
                'used' => $item['used'],
            ], $availability->items),
            'is_published' => $this->is_published,
            'max_spots' => $this->max_spots,
            'registration_deadline' => self::instant($this->registration_deadline),
            'registrations_count' => $this->registrationsCount(),
            'updated_at' => self::instant($this->updated_at),
            'updated_by' => $this->updater === null ? null : ['id' => $this->updater->getKey(), 'name' => $this->updater->name],
        ];
    }
}
