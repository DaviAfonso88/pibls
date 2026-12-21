<?php

declare(strict_types=1);

namespace App\Modules\Events\Enums;

/**
 * A categoria de um item da confraternização (ADR-031): o formulário público e o estoque agrupam os itens por ela.
 */
enum PartyItemCategory: string
{
    case Food = 'COMIDA';
    case Drink = 'BEBIDA';
    case Other = 'OUTROS';
}
