<?php

declare(strict_types=1);

namespace App\Modules\Events\ValueObjects;

use App\Modules\Events\Enums\PartyItemCategory;

/**
 * O estoque de uma confraternização num instante (ADR-031; BR-104): de cada item, o total configurado, as unidades já
 * escolhidas pelas inscrições e o que resta; quantas inscrições já contribuem por Pix; quantas pessoas (contando
 * acompanhantes) já estão inscritas. A inscrição cancelada é excluída (BR-034) e por isso devolve tudo.
 */
final readonly class PartyAvailability
{
    /**
     * @param  list<array{id: int, name: string, category: PartyItemCategory, quantity: int, used: int, remaining: int}>  $items
     */
    public function __construct(
        public array $items,
        public int $pixSlots,
        public int $pixUsed,
        public int $people,
        public int $registrations,
        public ?int $maxPeople,
    ) {}

    public function pixLeft(): int
    {
        return max(0, $this->pixSlots - $this->pixUsed);
    }

    /** Pessoas que ainda cabem no evento; `null` = sem limite. */
    public function peopleLeft(): ?int
    {
        return $this->maxPeople === null ? null : max(0, $this->maxPeople - $this->people);
    }

    /**
     * O que não cabe mais para esta escolha (BR-104): as vagas do evento, a contribuição por Pix e cada item sem unidades
     * suficientes, pelo nome.
     *
     * @return list<array{code: string, name: string}>
     */
    public function shortages(PartyRegistration $choice): array
    {
        $missing = [];

        $peopleLeft = $this->peopleLeft();
        if ($peopleLeft !== null && $choice->people() > $peopleLeft) {
            $missing[] = ['code' => 'people', 'name' => 'Vagas do evento'];
        }

        if ($choice->paysPix() && $this->pixLeft() <= 0) {
            $missing[] = ['code' => 'pix', 'name' => 'Contribuição por Pix'];
        }

        $remaining = [];
        foreach ($this->items as $item) {
            $remaining[$item['id']] = $item;
        }

        foreach ($choice->items as $id => $quantity) {
            $item = $remaining[$id] ?? null;
            if ($item === null || $quantity > $item['remaining']) {
                $missing[] = ['code' => "item:{$id}", 'name' => $item['name'] ?? ''];
            }
        }

        return $missing;
    }
}
