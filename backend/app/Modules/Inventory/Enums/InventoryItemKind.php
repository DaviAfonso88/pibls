<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Enums;

/** Material de consumo (papel, copos) ou bem do patrimônio (cadeira, sofá). */
enum InventoryItemKind: string
{
    case Consumo = 'CONSUMO';
    case Patrimonio = 'PATRIMONIO';

    public function label(): string
    {
        return match ($this) {
            self::Consumo => 'Material de consumo',
            self::Patrimonio => 'Patrimônio',
        };
    }
}
