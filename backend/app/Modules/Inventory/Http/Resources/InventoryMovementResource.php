<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Http\Resources;

use App\Modules\Inventory\Models\InventoryHistoryEntry;
use Illuminate\Http\Request;

/**
 * Uma linha da lista geral de movimentações: a ocorrência do histórico mais o item resumido (`InventoryItemRef`).
 *
 * @mixin InventoryHistoryEntry
 */
final class InventoryMovementResource extends InventoryHistoryEntryResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            ...parent::toArray($request),
            'item' => ['id' => $this->item->id, 'name' => $this->item->name, 'unit' => $this->item->unit],
        ];
    }
}
