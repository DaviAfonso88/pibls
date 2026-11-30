<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Http\Resources;

use App\Modules\Inventory\Models\InventoryItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Uma linha da lista de itens (`InventoryItemListItem` no contrato).
 *
 * @mixin InventoryItem
 */
class InventoryItemListResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'category' => $this->category,
            'kind' => $this->kind,
            'unit' => $this->unit,
            'quantity' => $this->quantity,
            'minimum_quantity' => $this->minimum_quantity,
            'location' => $this->location,
            'is_active' => $this->is_active,
            // BR-099: o selo "Repor"
            'needs_restock' => $this->resource->needsRestock(),
        ];
    }
}
