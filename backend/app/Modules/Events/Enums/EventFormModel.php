<?php

declare(strict_types=1);

namespace App\Modules\Events\Enums;

/**
 * O modelo do formulário de inscrição (ADR-031). `PADRAO` é o formulário dinâmico (`form_schema`, BR-031); `FESTA` é a
 * confraternização: faixa etária, acompanhantes e a contribuição em itens, por Pix ou nenhuma, com o estoque do evento.
 */
enum EventFormModel: string
{
    case Standard = 'PADRAO';
    case Party = 'FESTA';
}
