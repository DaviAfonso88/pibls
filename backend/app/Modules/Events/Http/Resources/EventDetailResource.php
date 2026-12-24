<?php

declare(strict_types=1);

namespace App\Modules\Events\Http\Resources;

use App\Modules\Events\Actions\ReadPartyAvailability;
use App\Modules\Events\Models\Event;
use App\Modules\Events\ValueObjects\PartyAvailability;
use Illuminate\Http\Request;

/**
 * `EventPublicDetail` (contracts/openapi.yaml): o resumo mais a descrição (HTML sanitizado), o banner grande, o aviso de
 * menores e o formulário de inscrição. Na confraternização (ADR-031), `party` traz as regras que o formulário mostra e o
 * que resta de cada item, das vagas por Pix e das vagas de pessoas, sem nada de quem escolheu.
 *
 * @mixin Event
 */
class EventDetailResource extends EventSummaryResource
{
    private ?PartyAvailability $availability = null;

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            ...parent::toArray($request),
            'description' => $this->description,
            'banner_url' => $this->bannerUrl(),
            'has_minors' => $this->has_minors,
            // Os campos fixos que o formulário pede (ADR-025): o que estiver desligado não aparece na inscrição
            'asks_participant_name' => $this->asks_participant_name,
            'asks_phone' => $this->asks_phone,
            'asks_email' => $this->asks_email,
            'form_schema' => array_values($this->form_schema),
            'form_model' => $this->form_model->value,
            'party' => $this->isParty() ? $this->publicParty($this->partyAvailability()) : null,
        ];
    }

    /** O estoque, calculado uma vez por resposta (o painel o reaproveita). */
    protected function partyAvailability(): PartyAvailability
    {
        return $this->availability ??= app(ReadPartyAvailability::class)($this->resource);
    }

    /**
     * @return array<string, mixed>
     */
    protected function publicParty(PartyAvailability $availability): array
    {
        $config = $this->partyConfig();

        return [
            'accepts_pix' => $config->acceptsPix,
            'pix_amount_cents' => $config->pixAmountCents,
            'pix_per_person' => $config->pixPerPerson,
            'pix_slots' => $config->acceptsPix ? $config->pixSlots : 0,
            'pix_slots_left' => $availability->pixLeft(),
            'accepts_no_contribution' => $config->acceptsNoContribution,
            'age_bands' => $config->toArray()['age_bands'],
            'asks_age_band' => $config->asksAgeBand,
            'max_companions' => $config->maxCompanions,
            'accepts_family' => $config->acceptsFamily,
            'people_left' => $availability->peopleLeft(),
            'items' => array_map(fn (array $item): array => [
                'id' => $item['id'],
                'name' => $item['name'],
                'category' => $item['category']->value,
                'remaining' => $item['remaining'],
            ], $availability->items),
        ];
    }
}
