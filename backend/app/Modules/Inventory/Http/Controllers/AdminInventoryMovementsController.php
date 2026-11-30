<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Http\Controllers;

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Actions\RecordMovement;
use App\Modules\Inventory\Http\Requests\RecordMovementRequest;
use App\Modules\Inventory\Http\Resources\InventoryHistoryEntryResource;
use App\Modules\Inventory\Http\Resources\InventoryItemDetailResource;
use App\Modules\Inventory\Models\InventoryItem;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;

/**
 * As movimentações do estoque (CAP-21). Registrar exige `estoque.write` na rota (BR-076). Não há rota para alterar nem
 * excluir uma movimentação (BR-098): o erro se corrige com outra.
 */
final class AdminInventoryMovementsController
{
    /** `POST /api/admin/inventory/items/{id}/movements` (BR-092 a BR-095). */
    public function store(RecordMovementRequest $request, InventoryItem $item, RecordMovement $record): JsonResponse
    {
        $user = $request->user();

        if (! $user instanceof User) {
            throw new AuthenticationException;
        }

        $entry = $record($item, $request->kind(), $request->amount(), $request->note(), $user);
        $updated = $entry->item;
        $updated->load(['createdBy:id,name,is_active', 'updatedBy:id,name,is_active']);

        return response()->json(['data' => [
            'entry' => (new InventoryHistoryEntryResource($entry))->resolve($request),
            'item' => (new InventoryItemDetailResource($updated))->resolve($request),
        ]], 201);
    }
}
