<?php

declare(strict_types=1);

namespace App\Shared\Support;

/**
 * Linha de uma planilha CSV que o Excel em português abre com acentos e colunas certos: UTF-8 (o arquivo começa com o
 * `BOM`), separador `;` e CRLF. Usada nas exportações de inscritos (FR-061) e do estoque.
 */
final class CsvLine
{
    public const BOM = "\xEF\xBB\xBF";

    /** @param  list<string>  $cells */
    public static function of(array $cells): string
    {
        return implode(';', array_map(self::cell(...), $cells))."\r\n";
    }

    /**
     * Uma célula: entre aspas se tiver `;`, aspas ou quebra de linha. Texto que começa com `=`, `+`, `-`, `@`, tabulação ou
     * retorno de carro ganha um apóstrofo na frente, para a planilha não executá-lo como fórmula (CSV injection). Número
     * (com vírgula decimal) não é texto: sai como está.
     */
    public static function cell(string $value): string
    {
        $isNumber = preg_match('/^-?\d+(,\d+)?$/', $value) === 1;

        if (! $isNumber && $value !== '' && str_contains("=+-@\t\r", $value[0])) {
            $value = "'".$value;
        }

        if (preg_match('/[;"\r\n]/', $value) === 1) {
            return '"'.str_replace('"', '""', $value).'"';
        }

        return $value;
    }
}
