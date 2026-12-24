<?php

declare(strict_types=1);

namespace App\Modules\Events\ValueObjects;

use App\Modules\Events\Enums\PartyAgeBand;
use App\Shared\ValueObjects\InvalidValueObject;

/**
 * As regras de uma confraternização (ADR-031), gravadas em `events.party_config`:
 *
 * - contribuição por Pix (opcional): o valor, quantas inscrições podem contribuir assim e se o valor é por pessoa;
 * - se o formulário mostra "Não consigo contribuir agora";
 * - se o formulário pede a faixa etária e quais são aceitas (sem pedir, vale qualquer idade; ADR-032);
 * - o limite de pessoas no evento (contando acompanhantes e famílias; 0 = sem limite), quantos acompanhantes cada
 *   inscrição pode levar (0 = cada pessoa faz a sua) e se aceita inscrição por família (ADR-032).
 *
 * O `reason` do `InvalidValueObject` é o nome do campo, para o erro cair no lugar certo do painel.
 */
final readonly class PartyConfig
{
    public const MAX_COMPANIONS = 10;

    public const MAX_PEOPLE = 10000;

    public const MAX_PIX_CENTS = 1_000_000;

    public const MAX_PIX_SLOTS = 10000;

    /**
     * @param  list<PartyAgeBand>  $ageBands
     */
    private function __construct(
        public bool $acceptsPix,
        public int $pixAmountCents,
        public int $pixSlots,
        public bool $pixPerPerson,
        public bool $acceptsNoContribution,
        public array $ageBands,
        public int $maxPeople,
        public int $maxCompanions,
        public bool $asksAgeBand,
        public bool $acceptsFamily,
    ) {}

    /** O ponto de partida de uma confraternização nova: Pix de R$ 40,00 para 10 inscrições e todas as idades. */
    public static function defaults(): self
    {
        return new self(true, 4000, 10, false, true, PartyAgeBand::cases(), 0, 0, true, false);
    }

    /**
     * @param  array<array-key, mixed>  $data  como o painel envia (ou como está gravado)
     *
     * @throws InvalidValueObject
     */
    public static function from(array $data): self
    {
        $acceptsPix = self::flag($data, 'accepts_pix', true);
        // Com o Pix desligado, valor e vagas ficam guardados como estão (ou zero), sem exigir nada
        $least = $acceptsPix ? 1 : 0;
        $fallback = $acceptsPix ? null : 0;
        // Configuração gravada antes da ADR-032: pede a faixa etária e não aceita família, como era
        $asksAgeBand = self::flag($data, 'asks_age_band', true);

        return new self(
            $acceptsPix,
            self::integer($data, 'pix_amount_cents', $least, self::MAX_PIX_CENTS, 'Informe o valor da contribuição por Pix (até R$ 10.000,00).', $fallback),
            self::integer($data, 'pix_slots', $least, self::MAX_PIX_SLOTS, 'Informe quantas inscrições podem contribuir por Pix (de 1 a 10.000).', $fallback),
            self::flag($data, 'pix_per_person', false),
            self::flag($data, 'accepts_no_contribution', true),
            self::ageBands($data['age_bands'] ?? null, $asksAgeBand),
            self::integer($data, 'max_people', 0, self::MAX_PEOPLE, 'Informe o limite de participantes (0 = sem limite).', 0),
            self::integer($data, 'max_companions', 0, self::MAX_COMPANIONS, 'No máximo '.self::MAX_COMPANIONS.' acompanhantes.', 0),
            $asksAgeBand,
            self::flag($data, 'accepts_family', false),
        );
    }

    /** A configuração gravada; uma que não vale mais cai nos padrões, para a página pública não quebrar. */
    public static function stored(mixed $value): self
    {
        if (! is_array($value)) {
            return self::defaults();
        }

        try {
            return self::from($value);
        } catch (InvalidValueObject) {
            return self::defaults();
        }
    }

    public function accepts(PartyAgeBand $band): bool
    {
        return in_array($band, $this->ageBands, true);
    }

    /**
     * @return array{accepts_pix: bool, pix_amount_cents: int, pix_slots: int, pix_per_person: bool, accepts_no_contribution: bool, age_bands: list<string>, max_people: int, max_companions: int, asks_age_band: bool, accepts_family: bool}
     */
    public function toArray(): array
    {
        return [
            'accepts_pix' => $this->acceptsPix,
            'pix_amount_cents' => $this->pixAmountCents,
            'pix_slots' => $this->pixSlots,
            'pix_per_person' => $this->pixPerPerson,
            'accepts_no_contribution' => $this->acceptsNoContribution,
            'age_bands' => array_map(fn (PartyAgeBand $band): string => $band->value, $this->ageBands),
            'max_people' => $this->maxPeople,
            'max_companions' => $this->maxCompanions,
            'asks_age_band' => $this->asksAgeBand,
            'accepts_family' => $this->acceptsFamily,
        ];
    }

    /**
     * @param  array<array-key, mixed>  $data
     */
    private static function flag(array $data, string $name, bool $default): bool
    {
        if (! array_key_exists($name, $data) || $data[$name] === null) {
            return $default;
        }

        return is_bool($data[$name]) ? $data[$name] : throw new InvalidValueObject($name, 'Use verdadeiro ou falso.');
    }

    /**
     * @param  array<array-key, mixed>  $data
     */
    private static function integer(array $data, string $name, int $min, int $max, string $message, ?int $default = null): int
    {
        $value = $data[$name] ?? null;

        if ($value === null && $default !== null) {
            return $default;
        }

        if (! is_int($value) || $value < $min || $value > $max) {
            throw new InvalidValueObject($name, $message);
        }

        return $value;
    }

    /**
     * @return list<PartyAgeBand>
     */
    private static function ageBands(mixed $value, bool $required): array
    {
        // Sem pedir a faixa etária, a lista vazia não é erro: volta completa se a pergunta for ligada de novo
        if ($value === null || (! $required && $value === [])) {
            return PartyAgeBand::cases();
        }

        $invalid = new InvalidValueObject('age_bands', 'Marque ao menos uma faixa etária.');

        if (! is_array($value) || $value === []) {
            throw $invalid;
        }

        $chosen = [];
        foreach ($value as $band) {
            $parsed = is_string($band) ? PartyAgeBand::tryFrom($band) : null;
            $chosen[] = $parsed ?? throw $invalid;
        }

        // Na ordem das faixas, sem repetir
        return array_values(array_filter(PartyAgeBand::cases(), fn (PartyAgeBand $band): bool => in_array($band, $chosen, true)));
    }
}
