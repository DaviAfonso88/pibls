<?php

declare(strict_types=1);

namespace App\Modules\Events\Enums;

/** Quem se inscreve na confraternização: membro da igreja ou convidado de alguém (ADR-031). */
enum PartyParticipantType: string
{
    case Member = 'MEMBRO';
    case Guest = 'CONVIDADO';
}
