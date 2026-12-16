<?php

declare(strict_types=1);

namespace App\Modules\Events\Enums;

/**
 * Como a pessoa contribui com a confraternização (BR-103): leva itens da lista, contribui por Pix ou os dois. Quem não
 * pode contribuir não tem contribuição (`null`), e só quando o evento aceita.
 */
enum PartyContribution: string
{
    case Items = 'ITENS';
    case Pix = 'PIX';
    case Both = 'AMBOS';

    public function takesItems(): bool
    {
        return $this !== self::Pix;
    }

    public function paysPix(): bool
    {
        return $this !== self::Items;
    }
}
