<?php

declare(strict_types=1);

use App\Shared\Support\CsvLine;

it('separa as células com ponto e vírgula e termina a linha com CRLF', function () {
    expect(CsvLine::of(['Nome', 'Quantidade', '']))->toBe("Nome;Quantidade;\r\n");
});

it('põe entre aspas o que tem separador, aspas ou quebra de linha', function (string $value, string $expected) {
    expect(CsvLine::cell($value))->toBe($expected);
})->with([
    'ponto e vírgula' => ['Copo; plástico', '"Copo; plástico"'],
    'aspas' => ['Mesa "grande"', '"Mesa ""grande"""'],
    'quebra de linha' => ["Linha 1\nLinha 2", "\"Linha 1\nLinha 2\""],
    'texto simples' => ['Cadeira', 'Cadeira'],
    'vazio' => ['', ''],
]);

it('não deixa a planilha executar texto como fórmula (CSV injection)', function (string $value, string $expected) {
    expect(CsvLine::cell($value))->toBe($expected);
})->with([
    'igual' => ['=1+1', "'=1+1"],
    'mais' => ['+55 31', "'+55 31"],
    'menos' => ['-cmd', "'-cmd"],
    'arroba' => ['@soma', "'@soma"],
    'tabulação' => ["\tx", "'\tx"],
    'retorno de carro' => ["\rx", "\"'\rx\""],
    'fórmula com separador' => ['=A1;B1', "\"'=A1;B1\""],
]);

it('deixa número como está, mesmo negativo e com vírgula decimal', function (string $value) {
    expect(CsvLine::cell($value))->toBe($value);
})->with(['10', '-3', '1,5', '-2,75']);

it('começa o arquivo com o BOM do UTF-8, para o Excel abrir os acentos', function () {
    expect(CsvLine::BOM)->toBe("\xEF\xBB\xBF");
});
