<?php

declare(strict_types=1);

namespace App\Modules\Events\Enums;

/**
 * As faixas etárias da confraternização (ADR-031). O evento escolhe quais aceita; a inscrição e cada acompanhante
 * informam a sua.
 */
enum PartyAgeBand: string
{
    case Child = 'CRIANCA';
    case Teen = 'ADOLESCENTE';
    case Youth = 'JOVEM';
    case Adult = 'ADULTO';

    /** O nome curto, para a lista de inscritos: "Criança", "Jovem". */
    public function label(): string
    {
        return match ($this) {
            self::Child => 'Criança',
            self::Teen => 'Adolescente',
            self::Youth => 'Jovem',
            self::Adult => 'Adulto',
        };
    }
}
