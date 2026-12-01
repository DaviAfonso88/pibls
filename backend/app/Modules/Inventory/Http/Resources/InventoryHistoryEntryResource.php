<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Http\Resources;

use App\Modules\Inventory\Models\InventoryHistoryEntry;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Uma ocorrência do histórico (`InventoryHistoryEntry` no contrato; FR-019, FR-020). Os campos de quantidade só existem
 * em movimentação; `changes` só em ocorrência de dados, com os valores crus para a tela traduzir.
 *
 * @mixin InventoryHistoryEntry
 */
class InventoryHistoryEntryResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'kind' => $this->kind,
            'quantity_delta' => $this->quantity_delta,
            'balance_before' => $this->balance_before,
            'balance_after' => $this->balance_after,
            'note' => $this->note,
            'changes' => $this->changes,
            'actor' => UserRef::of($this->actor),
            'created_at' => $this->created_at->utc()->toIso8601ZuluString(),
        ];
    }
}
