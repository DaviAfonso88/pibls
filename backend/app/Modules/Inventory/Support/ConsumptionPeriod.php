<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Support;

use Carbon\CarbonImmutable;

/**
 * Os meses de um ano que o relatório de consumo cobre, pelo calendário de Brasília (BR-101). Sem meses escolhidos, é o
 * ano inteiro; no ano corrente, de janeiro até o mês de hoje.
 */
final readonly class ConsumptionPeriod
{
    public const TIMEZONE = 'America/Sao_Paulo';

    private const MONTH_NAMES = [
        1 => 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
        'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
    ];

    /**
     * @param  list<int>  $months  de 1 a 12, em ordem e sem repetição
     */
    private function __construct(
        public int $year,
        public array $months,
        public bool $wholeYear,
    ) {}

    /** @param  list<int>  $months  vazio = ano inteiro */
    public static function of(int $year, array $months, CarbonImmutable $now): self
    {
        if ($months !== []) {
            $months = array_values(array_unique($months));
            sort($months);

            return new self($year, $months, false);
        }

        $today = $now->setTimezone(self::TIMEZONE);

        return new self($year, range(1, $year === $today->year ? $today->month : 12), true);
    }

    /** O primeiro instante do mês, em UTC. */
    public function startOf(int $month): CarbonImmutable
    {
        return $this->localStart($month)->utc();
    }

    /** O primeiro instante do mês seguinte, em UTC: não entra no mês. */
    public function endOf(int $month): CarbonImmutable
    {
        return $this->localStart($month)->addMonth()->utc();
    }

    public static function monthName(int $month): string
    {
        return self::MONTH_NAMES[$month];
    }

    private function localStart(int $month): CarbonImmutable
    {
        return CarbonImmutable::parse(sprintf('%04d-%02d-01 00:00:00', $this->year, $month), self::TIMEZONE);
    }
}
