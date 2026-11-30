<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Http\Controllers;

use App\Modules\Inventory\Actions\InventorySummary;
use App\Modules\Inventory\Models\InventoryItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

/** `GET /api/admin/inventory/summary`: os números do início do painel, para quem consulta ou gerencia o estoque. */
final class AdminInventorySummaryController
{
    public function show(InventorySummary $summary): JsonResponse
    {
        Gate::authorize('viewAny', InventoryItem::class);

        return response()->json(['data' => $summary()]);
    }
}
