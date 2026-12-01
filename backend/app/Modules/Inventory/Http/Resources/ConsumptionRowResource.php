<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Http\Resources;

use App\Modules\Inventory\Support\ConsumptionRow;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Uma linha do relatório de consumo (`ConsumptionRow` no contrato).
 *
 * @property ConsumptionRow $resource
 */
final class ConsumptionRowResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $row = $this->resource;
        $byMonth = [];

        foreach ($row->byMonth as $month => $quantity) {
            $byMonth[] = ['month' => $month, 'quantity' => $quantity];
        }

        return [
            'item' => [
                'id' => $row->item->id,
                'name' => $row->item->name,
                'category' => $row->item->category,
                'kind' => $row->item->kind,
                'unit' => $row->item->unit,
                'is_active' => $row->item->is_active,
            ],
            'by_month' => $byMonth,
            'total' => $row->total(),
            'withdrawals' => $row->withdrawals,
        ];
    }
}
