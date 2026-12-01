<?php

declare(strict_types=1);

use App\Shared\Support\TextNormalizer;

it('compara textos sem diferenciar caixa, acentos e espaços', function (string $text, string $expected) {
    expect(TextNormalizer::normalize($text))->toBe($expected);
})->with([
    'caixa' => ['COPO Plástico', 'copo plastico'],
    'acentos e cedilha' => ['José da Conceição', 'jose da conceicao'],
    'espaços nas pontas e repetidos' => ["  Copo \t  de \n vidro  ", 'copo de vidro'],
    'números e pontuação ficam' => ['Mesa 1,20 m (dobrável)', 'mesa 1,20 m (dobravel)'],
    'vazio' => ['   ', ''],
]);
