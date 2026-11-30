<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Http\Resources;

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Models\InventoryItem;
use Illuminate\Http\Request;

/**
 * Um item com a autoria (`InventoryItemDetail`; FR-019). `updated_at` e `updated_by` são a última alteração dos dados:
 * uma movimentação não mexe neles.
 *
 * @mixin InventoryItem
 */
final class InventoryItemDetailResource extends InventoryItemListResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            ...parent::toArray($request),
            'conservation_state' => $this->conservation_state,
            'notes' => $this->notes,
            // Volta no PATCH (BR-097)
            'version' => $this->version,
            'last_movement_at' => $this->last_movement_at?->utc()->toIso8601ZuluString(),
            'created_by' => self::author($this->createdBy),
            'created_at' => $this->created_at?->utc()->toIso8601ZuluString(),
            'updated_by' => self::author($this->updatedBy),
            'updated_at' => $this->updated_at?->utc()->toIso8601ZuluString(),
        ];
    }

    /**
     * Quem fez, também quando a conta já foi desativada (a tela mostra "(inativo)").
     *
     * @return array{id: int, name: string, is_active: bool}
     */
    private static function author(User $user): array
    {
        return ['id' => $user->id, 'name' => $user->name, 'is_active' => $user->is_active];
    }
}
