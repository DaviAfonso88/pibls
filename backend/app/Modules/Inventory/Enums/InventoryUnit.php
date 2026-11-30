<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Enums;

/** Unidade em que o item é contado. As quantidades são sempre inteiras. */
enum InventoryUnit: string
{
    case Unidade = 'UNIDADE';
    case Pacote = 'PACOTE';
    case Caixa = 'CAIXA';
    case Resma = 'RESMA';
    case Rolo = 'ROLO';
    case Frasco = 'FRASCO';
    case Galao = 'GALAO';
    case Fardo = 'FARDO';
    case Par = 'PAR';
    case Jogo = 'JOGO';
    case Kit = 'KIT';

    public function label(): string
    {
        return match ($this) {
            self::Unidade => 'Unidade',
            self::Pacote => 'Pacote',
            self::Caixa => 'Caixa',
            self::Resma => 'Resma',
            self::Rolo => 'Rolo',
            self::Frasco => 'Frasco',
            self::Galao => 'Galão',
            self::Fardo => 'Fardo',
            self::Par => 'Par',
            self::Jogo => 'Jogo',
            self::Kit => 'Kit',
        };
    }
}
