<?php

declare(strict_types=1);

namespace App\Modules\Events\ValueObjects;

use App\Modules\Events\Enums\PartyAgeBand;
use App\Modules\Events\Enums\PartyContribution;
use App\Modules\Events\Enums\PartyParticipantType;
use App\Shared\Support\TextNormalizer;
use App\Shared\ValueObjects\PersonName;

/**
 * O que uma pessoa escolheu ao se inscrever numa confraternização (ADR-031; BR-103, BR-105): faixa etária, se é membro ou
 * convidado (e de quem), os acompanhantes ou o tamanho da família (BR-110, ADR-032) e a contribuição (itens com quantidade,
 * Pix, os dois ou nenhuma). A faixa etária é nula quando o evento não a pede. Validado contra a configuração e os itens do evento lidos sob o bloqueio dele. Se as unidades ainda existem é outra regra (BR-104), da
 * `PartyAvailability`.
 *
 * Nas respostas da inscrição (cifradas, ADR-016) fica o texto que a equipe lê; a escolha dos itens também vai para
 * `event_registration_items`, que conta o estoque sem decifrar nada.
 */
final readonly class PartyRegistration
{
    public const MAX_UNITS = 999;

    public const MAX_INVITED_BY = 100;

    /** A família conta com quem faz a inscrição: menos de dois é inscrição individual. */
    public const MIN_FAMILY = 2;

    public const MAX_FAMILY = 30;

    /** As colunas da lista de inscritos, do PDF e do CSV de um evento Festa: `key` => rótulo. */
    public const COLUMNS = [
        'familia' => 'Pessoas da família',
        'faixa_etaria' => 'Faixa etária',
        'participante' => 'Participante',
        'contribuicao' => 'Contribuição',
        'acompanhantes' => 'Acompanhantes',
    ];

    /**
     * @param  array<int, int>  $items  id do item => unidades
     * @param  list<array{name: string, age_band: PartyAgeBand|null}>  $companions
     */
    private function __construct(
        public ?PartyAgeBand $ageBand,
        public PartyParticipantType $participantType,
        public ?string $invitedBy,
        public ?PartyContribution $contribution,
        public array $items,
        public array $companions,
        public ?int $familySize,
    ) {}

    /**
     * @param  array<int, string>  $itemNames  os itens do evento: id => nome
     * @param  array<array-key, mixed>  $input  o objeto `party` do pedido
     *
     * @throws InvalidRegistrationAnswers com o caminho de cada erro (`age_band`, `companions.0.name`…)
     */
    public static function from(PartyConfig $config, array $itemNames, array $input): self
    {
        $errors = [];

        $ageBand = self::band($input['age_band'] ?? null, $config);
        if ($ageBand === null && $config->asksAgeBand) {
            $errors['age_band'] = self::message('business.BR-103.0');
        }

        $type = is_string($input['participant_type'] ?? null) ? PartyParticipantType::tryFrom($input['participant_type']) : null;
        if ($type === null) {
            $errors['participant_type'] = self::message('business.BR-103.1');
        }

        $invitedBy = is_string($input['invited_by'] ?? null) ? trim((string) preg_replace('/\s+/u', ' ', $input['invited_by'])) : '';
        if ($type === PartyParticipantType::Guest && ($invitedBy === '' || mb_strlen($invitedBy) > self::MAX_INVITED_BY)) {
            $errors['invited_by'] = self::message('business.BR-103.2');
        }

        $familySize = self::familySize($input['family_size'] ?? null, $config, $errors);
        // Na inscrição por família vale só a quantidade: acompanhante com nome é da individual
        $companions = $familySize === null ? self::companions($input['companions'] ?? [], $config, $errors) : [];
        [$contribution, $items] = self::contribution($input, $config, $itemNames, $errors);

        if ($errors !== [] || $type === null) {
            throw new InvalidRegistrationAnswers($errors);
        }

        return new self(
            $ageBand,
            $type,
            $type === PartyParticipantType::Guest ? $invitedBy : null,
            $contribution,
            $items,
            $companions,
            $familySize,
        );
    }

    /** A família inteira ou o titular mais os acompanhantes: é o que conta no limite de pessoas do evento. */
    public function people(): int
    {
        return $this->familySize ?? 1 + count($this->companions);
    }

    public function paysPix(): bool
    {
        return $this->contribution?->paysPix() === true;
    }

    /** O valor da contribuição por Pix (por inscrição ou por pessoa), ou `null` quando não contribui assim. */
    public function pixCents(PartyConfig $config): ?int
    {
        if (! $this->paysPix()) {
            return null;
        }

        return $config->pixAmountCents * ($config->pixPerPerson ? $this->people() : 1);
    }

    /**
     * As respostas como a equipe as lê, no formato das do formulário dinâmico (`[{key, label, type, value}]`), na ordem das
     * colunas de `COLUMNS`.
     *
     * @param  array<int, string>  $itemNames
     * @return list<array{key: string, label: string, type: string, value: string|null}>
     */
    public function answers(PartyConfig $config, array $itemNames): array
    {
        $participant = $this->participantType === PartyParticipantType::Guest
            ? "Convidado de {$this->invitedBy}"
            : 'Membro';

        $values = [
            'familia' => $this->familySize === null ? null : (string) $this->familySize,
            'faixa_etaria' => $this->ageBand?->label(),
            'participante' => $participant,
            'contribuicao' => $this->contributionText($config, $itemNames),
            'acompanhantes' => $this->companions === []
                ? null
                : implode(', ', array_map(
                    fn (array $c): string => $c['age_band'] === null ? $c['name'] : "{$c['name']} ({$c['age_band']->label()})",
                    $this->companions,
                )),
        ];

        $answers = [];
        foreach (self::COLUMNS as $key => $label) {
            $answers[] = ['key' => $key, 'label' => $label, 'type' => 'TEXT', 'value' => $values[$key]];
        }

        return $answers;
    }

    /**
     * O que a tela de confirmação mostra e o lembrete do WhatsApp leva: os itens (nome e unidades), o valor do Pix, os
     * nomes dos acompanhantes e quantos são da família (nulo na inscrição individual).
     *
     * @param  array<int, string>  $itemNames
     * @return array{items: list<array{name: string, quantity: int}>, pix_cents: int|null, companions: list<string>, family_size: int|null}
     */
    public function receipt(PartyConfig $config, array $itemNames): array
    {
        $items = [];
        foreach ($this->items as $id => $quantity) {
            $items[] = ['name' => $itemNames[$id] ?? '', 'quantity' => $quantity];
        }

        return [
            'items' => $items,
            'pix_cents' => $this->pixCents($config),
            'companions' => array_map(fn (array $c): string => $c['name'], $this->companions),
            'family_size' => $this->familySize,
        ];
    }

    /** `R$ 40,00`. */
    public static function money(int $cents): string
    {
        return 'R$ '.number_format($cents / 100, 2, ',', '.');
    }

    /** `2× Refrigerante 2 L`, ou só o nome quando é uma unidade. */
    public static function itemText(string $name, int $quantity): string
    {
        return $quantity > 1 ? "{$quantity}× {$name}" : $name;
    }

    /**
     * @param  array<int, string>  $itemNames
     */
    private function contributionText(PartyConfig $config, array $itemNames): string
    {
        if ($this->contribution === null) {
            return 'Não consegue contribuir';
        }

        $parts = [];
        if ($this->items !== []) {
            $chosen = [];
            foreach ($this->items as $id => $quantity) {
                $chosen[] = self::itemText($itemNames[$id] ?? '', $quantity);
            }
            $parts[] = 'Itens: '.implode(', ', $chosen);
        }

        $pix = $this->pixCents($config);
        if ($pix !== null) {
            $parts[] = 'Pix '.self::money($pix);
        }

        return implode(' + ', $parts);
    }

    private static function band(mixed $value, PartyConfig $config): ?PartyAgeBand
    {
        // O evento que não pede a faixa etária descarta o que vier
        $band = $config->asksAgeBand && is_string($value) ? PartyAgeBand::tryFrom($value) : null;

        return $band !== null && $config->accepts($band) ? $band : null;
    }

    /**
     * BR-110: quantas pessoas da família vão, contando quem se inscreve; nulo é inscrição individual.
     *
     * @param  array<string, string>  $errors
     */
    private static function familySize(mixed $value, PartyConfig $config, array &$errors): ?int
    {
        if ($value === null) {
            return null;
        }

        if (! $config->acceptsFamily) {
            $errors['family_size'] = self::message('business.BR-110.1');

            return null;
        }

        if (! is_int($value) || $value < self::MIN_FAMILY || $value > self::MAX_FAMILY) {
            $errors['family_size'] = self::message('business.BR-110.0');

            return null;
        }

        return $value;
    }

    /**
     * @param  array<string, string>  $errors
     * @return list<array{name: string, age_band: PartyAgeBand|null}>
     */
    private static function companions(mixed $rows, PartyConfig $config, array &$errors): array
    {
        if (! is_array($rows)) {
            $errors['companions'] = self::message('business.BR-105.0');

            return [];
        }

        if (count($rows) > $config->maxCompanions) {
            $errors['companions'] = $config->maxCompanions === 0
                ? self::message('business.BR-105.2')
                : (string) preg_replace('/\\bN\\b/', (string) $config->maxCompanions, self::message('business.BR-105.3'));

            return [];
        }

        $companions = [];
        $seen = [];

        foreach (array_values($rows) as $index => $row) {
            $row = is_array($row) ? $row : [];
            $name = PersonName::tryFrom(is_string($row['name'] ?? null) ? $row['name'] : null);
            $band = self::band($row['age_band'] ?? null, $config);

            if ($name === null) {
                $errors["companions.{$index}.name"] = self::message('business.BR-105.0');
            }
            if ($band === null && $config->asksAgeBand) {
                $errors["companions.{$index}.age_band"] = self::message('business.BR-103.0');
            }
            if ($name === null || ($band === null && $config->asksAgeBand)) {
                continue;
            }

            $key = TextNormalizer::normalize($name->value());
            if (isset($seen[$key])) {
                $errors['companions'] = self::message('business.BR-105.1');
            }
            $seen[$key] = true;
            $companions[] = ['name' => $name->value(), 'age_band' => $band];
        }

        return $companions;
    }

    /**
     * @param  array<array-key, mixed>  $input
     * @param  array<int, string>  $itemNames
     * @param  array<string, string>  $errors
     * @return array{0: PartyContribution|null, 1: array<int, int>}
     */
    private static function contribution(array $input, PartyConfig $config, array $itemNames, array &$errors): array
    {
        // Sem a observação, a pessoa contribui: é o que o formulário mostra quando o evento não aceita "não consigo"
        $observation = $input['observation'] ?? 'NORMAL';

        if ($observation === 'NAO_CONSIGO') {
            if (! $config->acceptsNoContribution) {
                $errors['observation'] = self::message('business.BR-103.4');
            }

            return [null, []];
        }

        if ($observation !== 'NORMAL') {
            $errors['observation'] = self::message('business.BR-103.9');

            return [null, []];
        }

        $contribution = is_string($input['contribution'] ?? null) ? PartyContribution::tryFrom($input['contribution']) : null;
        if ($contribution === null) {
            $errors['contribution'] = self::message('business.BR-103.3');

            return [null, []];
        }

        if (! $config->acceptsPix && $contribution->paysPix()) {
            $errors['contribution'] = self::message('business.BR-103.5');

            return [null, []];
        }

        if (! $contribution->takesItems()) {
            return [$contribution, []];
        }

        $items = self::items($input['items'] ?? [], $itemNames, $errors);
        if ($items === [] && ! isset($errors['items'])) {
            $errors['items'] = self::message('business.BR-103.6');
        }

        return [$contribution, $items];
    }

    /**
     * @param  array<int, string>  $itemNames
     * @param  array<string, string>  $errors
     * @return array<int, int> id => unidades, na ordem da lista do evento
     */
    private static function items(mixed $rows, array $itemNames, array &$errors): array
    {
        if (! is_array($rows) || count($rows) > PartyItemList::MAX_ITEMS) {
            $errors['items'] = self::message('business.BR-103.6');

            return [];
        }

        $chosen = [];
        foreach ($rows as $row) {
            $id = is_array($row) ? ($row['item_id'] ?? null) : null;
            $quantity = is_array($row) ? ($row['quantity'] ?? 1) : null;

            if (! is_int($id) || ! isset($itemNames[$id])) {
                $errors['items'] = self::message('business.BR-103.7');

                return [];
            }

            if (! is_int($quantity) || $quantity < 1 || $quantity > self::MAX_UNITS) {
                $errors['items'] = self::message('business.BR-103.8');

                return [];
            }

            $chosen[$id] = $quantity;
        }

        // A ordem da lista do evento, não a do envio: o resumo e o lembrete saem iguais para todos
        $ordered = [];
        foreach (array_keys($itemNames) as $id) {
            if (isset($chosen[$id])) {
                $ordered[$id] = $chosen[$id];
            }
        }

        return $ordered;
    }

    /** O texto da regra (business.php), sempre como texto. */
    private static function message(string $key): string
    {
        $text = __($key);

        return is_string($text) ? $text : $key;
    }
}
