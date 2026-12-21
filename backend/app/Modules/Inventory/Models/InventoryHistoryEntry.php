<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Models;

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Enums\InventoryHistoryKind;
use Database\Factories\InventoryHistoryEntryFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use LogicException;

/**
 * Uma linha do histórico do item: movimentação (com o saldo antes e depois) ou ocorrência de cadastro (com os campos
 * alterados). Só inclusão: alterar ou apagar é erro de programação (BR-098). O teste de arquitetura barra também a
 * escrita em massa, que não dispara os eventos do model, menos na exclusão de um item sem movimentação (BR-102). `note` nunca vai para log, Sentry ou auditoria.
 *
 * @property int $id
 * @property int $item_id
 * @property InventoryHistoryKind $kind
 * @property int|null $quantity_delta
 * @property int|null $balance_before
 * @property int|null $balance_after
 * @property string|null $note
 * @property array<string, array{before: mixed, after: mixed}>|null $changes
 * @property int $actor_user_id
 * @property Carbon $created_at
 */
#[UseFactory(InventoryHistoryEntryFactory::class)]
#[Table(name: 'inventory_history')]
#[Fillable([
    'item_id', 'kind', 'quantity_delta', 'balance_before', 'balance_after', 'note', 'changes', 'actor_user_id',
])]
class InventoryHistoryEntry extends Model
{
    /** @use HasFactory<InventoryHistoryEntryFactory> */
    use HasFactory;

    public const UPDATED_AT = null;

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('BR-098: o histórico do estoque não é alterado.'));
        static::deleting(fn () => throw new LogicException('BR-098: o histórico do estoque não é apagado.'));
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'item_id' => 'integer',
            'kind' => InventoryHistoryKind::class,
            'quantity_delta' => 'integer',
            'balance_before' => 'integer',
            'balance_after' => 'integer',
            'changes' => 'array',
            'actor_user_id' => 'integer',
            'created_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<InventoryItem, $this> */
    public function item(): BelongsTo
    {
        return $this->belongsTo(InventoryItem::class, 'item_id');
    }

    /** @return BelongsTo<User, $this> */
    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_user_id');
    }
}
