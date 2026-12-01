<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Enums\ConservationState;
use App\Modules\Inventory\Enums\InventoryCategory;
use App\Modules\Inventory\Enums\InventoryItemKind;
use App\Modules\Inventory\Enums\InventoryUnit;
use App\Modules\Inventory\Models\InventoryHistoryEntry;
use App\Modules\Inventory\Models\InventoryItem;
use App\Shared\Support\TextNormalizer;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * Itens falsos. O estado padrão é um item de consumo ativo, sem saldo e sem histórico; `withInitialBalance()` deixa o
 * item como o cadastro do painel o deixaria, com o histórico coerente com o saldo (BR-091).
 *
 * @extends Factory<InventoryItem>
 */
class InventoryItemFactory extends Factory
{
    protected $model = InventoryItem::class;

    private const NAMES = [
        'Papel A4', 'Caneta azul', 'Copo plástico 200 ml', 'Vasilha com tampa', 'Detergente', 'Água sanitária',
        'Guardanapo', 'Saco de lixo 100 L', 'Pilha AA', 'Fita adesiva',
    ];

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            // O número evita repetir o nome, que é único (BR-090)
            'name' => fake()->randomElement(self::NAMES).' '.fake()->unique()->numberBetween(1, 999_999),
            'name_normalized' => fn (array $attributes) => TextNormalizer::normalize((string) $attributes['name']),
            'category' => fake()->randomElement(InventoryCategory::cases()),
            'kind' => InventoryItemKind::Consumo,
            'unit' => fake()->randomElement(InventoryUnit::cases()),
            'location' => fake()->randomElement(['Armário da secretaria', 'Despensa da cozinha', 'Depósito 1']),
            'minimum_quantity' => null,
            'conservation_state' => null,
            'notes' => null,
            'quantity' => 0,
            'is_active' => true,
            'version' => 1,
            'last_movement_at' => null,
            'created_by' => User::factory(),
            'updated_by' => fn (array $attributes) => $attributes['created_by'],
        ];
    }

    public function patrimonio(): static
    {
        return $this->state(fn () => [
            'name' => fake()->randomElement(['Cadeira plástica', 'Sofá de 3 lugares', 'Mesa dobrável', 'Caixa de som'])
                .' '.fake()->unique()->numberBetween(1, 999_999),
            'category' => InventoryCategory::Mobiliario,
            'kind' => InventoryItemKind::Patrimonio,
            'unit' => InventoryUnit::Unidade,
            'location' => 'Salão social',
            'conservation_state' => ConservationState::Bom,
        ]);
    }

    /** Desativado: sempre com saldo zero (BR-096). */
    public function inactive(): static
    {
        return $this->state(fn () => ['is_active' => false, 'quantity' => 0]);
    }

    /** O item com o `CADASTRO` e, se a quantidade for maior que zero, o `SALDO_INICIAL` no histórico. */
    public function withInitialBalance(int $quantity): static
    {
        return $this
            ->state(fn () => ['quantity' => $quantity, 'last_movement_at' => $quantity > 0 ? now() : null])
            ->afterCreating(function (InventoryItem $item) use ($quantity): void {
                InventoryHistoryEntry::factory()->create([
                    'item_id' => $item->getKey(),
                    'actor_user_id' => $item->created_by,
                    'changes' => [
                        'name' => ['before' => null, 'after' => $item->name],
                        'category' => ['before' => null, 'after' => $item->category->value],
                        'kind' => ['before' => null, 'after' => $item->kind->value],
                        'unit' => ['before' => null, 'after' => $item->unit->value],
                    ],
                ]);

                if ($quantity > 0) {
                    InventoryHistoryEntry::factory()->initialBalance($quantity)->create([
                        'item_id' => $item->getKey(),
                        'actor_user_id' => $item->created_by,
                    ]);
                }
            });
    }
}
