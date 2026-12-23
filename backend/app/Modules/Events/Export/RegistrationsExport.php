<?php

declare(strict_types=1);

namespace App\Modules\Events\Export;

use App\Modules\Events\Models\Event;
use App\Modules\Events\Models\EventRegistration;
use App\Shared\Support\CsvLine;
use App\Shared\ValueObjects\PhoneNumber;
use Generator;

/**
 * A planilha das inscrições de um evento (FR-061), no formato do `CsvLine` (UTF-8 com BOM e separador `;`). As colunas
 * são as mesmas do PDF do painel: os campos fixos e uma por pergunta do formulário, na ordem dele (na confraternização,
 * as colunas fixas dela: pessoas da família, faixa etária, participante, contribuição e acompanhantes). Sem inscrições,
 * só o cabeçalho. As linhas saem por *streaming*, `CHUNK` por vez.
 */
final class RegistrationsExport
{
    public const BOM = CsvLine::BOM;

    private const CHUNK = 200;

    private const TIMEZONE = 'America/Sao_Paulo';

    public function __construct(private readonly Event $event) {}

    /** `inscritos-<slug>-AAAAMMDD.csv`, com a data de hoje em Brasília. */
    public function filename(): string
    {
        return sprintf('inscritos-%s-%s.csv', $this->event->slug, now(self::TIMEZONE)->format('Ymd'));
    }

    /** @return Generator<int, string> */
    public function lines(): Generator
    {
        yield self::BOM.CsvLine::of($this->headers());

        $fields = $this->event->answerColumns();

        foreach ($this->event->registrations()->orderBy('created_at')->orderBy('id')->lazyById(self::CHUNK) as $registration) {
            yield CsvLine::of($this->cells($registration, $fields));
        }
    }

    /** @return list<string> */
    public function headers(): array
    {
        $headers = ['Inscrito em', $this->event->isParty() ? 'Quem fez a inscrição' : 'Nome', 'Telefone', 'E-mail'];

        if ($this->event->has_minors) {
            array_push($headers, 'Responsável', 'Telefone do responsável');
        }

        foreach ($this->event->answerColumns() as $column) {
            $headers[] = $column['label'];
        }

        return $headers;
    }

    /**
     * @param  list<array{key: string, label: string}>  $fields
     * @return list<string>
     */
    private function cells(EventRegistration $registration, array $fields): array
    {
        $cells = [
            $registration->created_at->setTimezone(self::TIMEZONE)->format('d/m/Y H:i'),
            (string) $registration->participant_name,
            self::phone($registration->phone),
            (string) $registration->email,
        ];

        if ($this->event->has_minors) {
            array_push($cells, (string) $registration->guardian_name, self::phone($registration->guardian_phone));
        }

        $answers = [];
        foreach ($registration->answers as $answer) {
            $answers[(string) ($answer['key'] ?? '')] = $answer;
        }

        foreach ($fields as $field) {
            $cells[] = self::answer($answers[(string) $field['key']] ?? null);
        }

        return $cells;
    }

    private static function phone(?string $e164): string
    {
        if ($e164 === null || $e164 === '') {
            return '';
        }

        return PhoneNumber::tryFrom($e164)?->formatted() ?? $e164;
    }

    /** @param  array<string, mixed>|null  $answer */
    private static function answer(?array $answer): string
    {
        $value = $answer['value'] ?? null;

        return match (true) {
            $value === null || $value === '' => '',
            is_bool($value) => $value ? 'Sim' : 'Não',
            is_int($value) || is_float($value) => str_replace('.', ',', (string) $value),
            is_array($value) => implode(', ', array_map(strval(...), $value)),
            ($answer['type'] ?? null) === 'DATE' && preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', (string) $value, $date) === 1 => "{$date[3]}/{$date[2]}/{$date[1]}",
            default => (string) $value,
        };
    }
}
