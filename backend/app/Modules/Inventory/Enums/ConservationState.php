<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Enums;

/** Estado de conservação, só para patrimônio (BR-100). */
enum ConservationState: string
{
    case Novo = 'NOVO';
    case Bom = 'BOM';
    case Regular = 'REGULAR';
    case Ruim = 'RUIM';

    public function label(): string
    {
        return match ($this) {
            self::Novo => 'Novo',
            self::Bom => 'Bom',
            self::Regular => 'Regular',
            self::Ruim => 'Ruim',
        };
    }
}
