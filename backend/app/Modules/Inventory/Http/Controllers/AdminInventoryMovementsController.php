<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Http\Controllers;

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Actions\ListMovements;
use App\Modules\Inventory\Actions\RecordMovement;
use App\Modules\Inventory\Http\Requests\ListMovementsRequest;
use App\Modules\Inventory\Http\Requests\RecordMovementRequest;
use App\Modules\Inventory\Http\Resources\InventoryHistoryEntryResource;
use App\Modules\Inventory\Http\Resources\InventoryItemDetailResource;
use App\Modules\Inventory\Http\Resources\InventoryMovementResource;
use App\Modules\Inventory\Http\Resources\UserRef;
use App\Modules\Inventory\Models\InventoryItem;
use App\Shared\Http\PageMeta;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;

/**
 * As movimentações do estoque (CAP-21). Consultar é `estoque.read` ou `estoque.write`; registrar exige
 * `estoque.write` na rota (BR-076). Não há rota para alterar nem
 * excluir uma movimentação (BR-098): o erro se corrige com outra.
 */
final class AdminInventoryMovementsController
{
    /** `GET /api/admin/inventory/movements`: as movimentações de todos os itens e quem já registrou alguma (FR-023). */
    public function index(ListMovementsRequest $request, ListMovements $list): JsonResponse
    {
        $movements = $list(
            $request->filters(),
            $request->integer('page', 1),
            $request->integer('per_page', ListMovements::DEFAULT_PER_PAGE),
        );

        return response()->json([
            'data' => InventoryMovementResource::collection($movements->items())->resolve($request),
            'meta' => [
                ...PageMeta::of($movements),
                'actors' => $list->actors()->map(fn (User $actor) => UserRef::of($actor))->values()->all(),
            ],
        ]);
    }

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
