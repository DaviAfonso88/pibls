<?php

declare(strict_types=1);

namespace App\Shared\Support;

use Illuminate\Support\Str;

/**
 * A forma de um texto usada para comparar: minúsculas, sem acentos, sem espaços nas pontas e com os espaços internos
 * colapsados. `José  da Conceição` → `jose da conceicao`. Nomes de pessoa (BR-022) e de item do estoque (BR-090).
 */
final class TextNormalizer
{
    public static function normalize(string $text): string
    {
        return Str::of($text)->ascii()->lower()->squish()->toString();
    }
}
