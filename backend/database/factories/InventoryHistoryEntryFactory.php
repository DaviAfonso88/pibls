<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Enums\InventoryHistoryKind;
use App\Modules\Inventory\Models\InventoryHistoryEntry;
use App\Modules\Inventory\Models\InventoryItem;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * Linhas falsas do histórico. O estado padrão é a ocorrência de cadastro, que não mexe em quantidade; os estados de
 * movimentação preenchem o saldo antes e depois. Manter o `quantity` do item coerente é de quem usa.
 *
 * @extends Factory<InventoryHistoryEntry>
 */
class InventoryHistoryEntryFactory extends Factory
{
    protected $model = InventoryHistoryEntry::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'item_id' => InventoryItem::factory(),
            'kind' => InventoryHistoryKind::Cadastro,
            'quantity_delta' => null,
            'balance_before' => null,
            'balance_after' => null,
            'note' => null,
            'changes' => ['name' => ['before' => null, 'after' => 'Item de teste']],
            'actor_user_id' => User::factory(),
        ];
    }

    public function initialBalance(int $quantity): static
    {
        return $this->movement(InventoryHistoryKind::SaldoInicial, $quantity, 0);
    }

    /** Uma movimentação: `$delta` com sinal, aplicado sobre `$balanceBefore`. */
    public function movement(InventoryHistoryKind $kind, int $delta, int $balanceBefore): static
    {
        return $this->state(fn () => [
            'kind' => $kind,
            'quantity_delta' => $delta,
            'balance_before' => $balanceBefore,
            'balance_after' => $balanceBefore + $delta,
            'changes' => null,
        ]);
    }
}
