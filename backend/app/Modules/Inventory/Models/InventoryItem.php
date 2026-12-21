<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Models;

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Enums\ConservationState;
use App\Modules\Inventory\Enums\InventoryCategory;
use App\Modules\Inventory\Enums\InventoryItemKind;
use App\Modules\Inventory\Enums\InventoryUnit;
use Database\Factories\InventoryItemFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * Item do almoxarifado: material de consumo ou patrimônio (CAP-21). Sai de uso pela desativação (BR-096); só é excluído sem movimentação (BR-102).
 * `quantity` só muda por movimentação (BR-091); `updated_at` e `updated_by` registram a última alteração dos dados.
 *
 * @property int $id
 * @property string $name
 * @property string $name_normalized
 * @property InventoryCategory $category
 * @property InventoryItemKind $kind
 * @property InventoryUnit $unit
 * @property string|null $location
 * @property int|null $minimum_quantity
 * @property ConservationState|null $conservation_state
 * @property string|null $notes
 * @property int $quantity
 * @property bool $is_active
 * @property int $version
 * @property Carbon|null $last_movement_at
 * @property int $created_by
 * @property int $updated_by
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[UseFactory(InventoryItemFactory::class)]
#[Table(name: 'inventory_items')]
#[Fillable([
    'name', 'name_normalized', 'category', 'kind', 'unit', 'location', 'minimum_quantity', 'conservation_state',
    'notes', 'quantity', 'is_active', 'version', 'last_movement_at', 'created_by', 'updated_by',
])]
class InventoryItem extends Model
{
    /** @use HasFactory<InventoryItemFactory> */
    use HasFactory;

    /** @var array<string, mixed> */
    protected $attributes = [
        'quantity' => 0,
        'is_active' => true,
        'version' => 1,
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'category' => InventoryCategory::class,
            'kind' => InventoryItemKind::class,
            'unit' => InventoryUnit::class,
            'conservation_state' => ConservationState::class,
            'minimum_quantity' => 'integer',
            'quantity' => 'integer',
            'is_active' => 'boolean',
            'version' => 'integer',
            'last_movement_at' => 'datetime',
            'created_by' => 'integer',
            'updated_by' => 'integer',
        ];
    }

    /** BR-099: item ativo, com mínimo definido e saldo igual ou menor que ele. */
    public function needsRestock(): bool
    {
        return $this->is_active && $this->minimum_quantity !== null && $this->quantity <= $this->minimum_quantity;
    }

    /**
     * BR-099 em consulta: os mesmos itens para os quais `needsRestock()` é verdadeiro.
     *
     * @param  Builder<InventoryItem>  $query
     */
    #[Scope]
    protected function needingRestock(Builder $query): void
    {
        $query->where('is_active', true)
            ->whereNotNull('minimum_quantity')
            ->whereColumn('quantity', '<=', 'minimum_quantity');
    }

    /** @return HasMany<InventoryHistoryEntry, $this> */
    public function history(): HasMany
    {
        return $this->hasMany(InventoryHistoryEntry::class, 'item_id');
    }

    /** @return BelongsTo<User, $this> */
    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** @return BelongsTo<User, $this> */
    public function updatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
