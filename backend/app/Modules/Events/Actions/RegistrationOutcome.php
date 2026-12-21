<?php

declare(strict_types=1);

namespace App\Modules\Events\Actions;

use App\Modules\Events\Models\EventRegistration;

/**
 * Resultado de uma inscrição: o registro gravado e, na confraternização (ADR-031), o que a pessoa ficou de levar e de
 * contribuir, para a tela de confirmação e o lembrete do WhatsApp.
 */
final readonly class RegistrationOutcome
{
    /**
     * @param  array{items: list<array{name: string, quantity: int}>, pix_cents: int|null, companions: list<string>}|null  $party
     */
    public function __construct(
        public EventRegistration $registration,
        public ?array $party,
    ) {}
}
