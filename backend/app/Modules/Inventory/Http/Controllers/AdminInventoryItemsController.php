<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Http\Controllers;

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Actions\CreateInventoryItem;
use App\Modules\Inventory\Actions\DeactivateInventoryItem;
use App\Modules\Inventory\Actions\DeleteInventoryItem;
use App\Modules\Inventory\Actions\ExportInventoryItems;
use App\Modules\Inventory\Actions\ListInventoryItems;
use App\Modules\Inventory\Actions\ListItemHistory;
use App\Modules\Inventory\Actions\ReactivateInventoryItem;
use App\Modules\Inventory\Actions\UpdateInventoryItem;
use App\Modules\Inventory\Http\Requests\ListInventoryItemsRequest;
use App\Modules\Inventory\Http\Requests\ListItemHistoryRequest;
use App\Modules\Inventory\Http\Requests\StoreInventoryItemRequest;
use App\Modules\Inventory\Http\Requests\UpdateInventoryItemRequest;
use App\Modules\Inventory\Http\Resources\InventoryHistoryEntryResource;
use App\Modules\Inventory\Http\Resources\InventoryItemDetailResource;
use App\Modules\Inventory\Http\Resources\InventoryItemListResource;
use App\Modules\Inventory\Models\InventoryItem;
use App\Shared\Http\PageMeta;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Os itens do almoxarifado no painel (CAP-21). Consultar passa pela `InventoryItemPolicy` (`estoque.read` ou
 * `estoque.write`); escrever exige `estoque.write` na rota (BR-076). Excluir só vale para item sem movimentação (BR-102).
 */
final class AdminInventoryItemsController
{
    /** `GET /api/admin/inventory/items`: a lista filtrada e os locais já usados. */
    public function index(ListInventoryItemsRequest $request, ListInventoryItems $list): JsonResponse
    {
        $items = $list(
            $request->filters(),
            $request->integer('page', 1),
            $request->integer('per_page', ListInventoryItems::DEFAULT_PER_PAGE),
        );

        return response()->json([
            'data' => InventoryItemListResource::collection($items->items())->resolve($request),
            'meta' => [...PageMeta::of($items), 'locations' => $list->locations()],
        ]);
    }

    /** `GET /api/admin/inventory/items/export.csv`: a lista filtrada, sem paginar (FR-024). */
    public function export(ListInventoryItemsRequest $request, ExportInventoryItems $export): StreamedResponse
    {
        $csv = $export($request->filters());

        return response()->stream(function () use ($csv): void {
            foreach ($csv->lines() as $line) {
                echo $line;
            }
        }, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$csv->filename().'"',
            'Cache-Control' => 'no-store',
            'X-Accel-Buffering' => 'no',
        ]);
    }

    /** `GET /api/admin/inventory/items/{id}`. */
    public function show(InventoryItem $item): JsonResponse
    {
        Gate::authorize('view', $item);

        return $this->respond($item);
    }

    /** `GET /api/admin/inventory/items/{id}/history` (BR-098). */
    public function history(ListItemHistoryRequest $request, InventoryItem $item, ListItemHistory $list): JsonResponse
    {
        $entries = $list(
            $item,
            $request->integer('page', 1),
            $request->integer('per_page', ListItemHistory::DEFAULT_PER_PAGE),
        );

        return response()->json([
            'data' => InventoryHistoryEntryResource::collection($entries->items())->resolve($request),
            'meta' => PageMeta::of($entries),
        ]);
    }

    /** `POST /api/admin/inventory/items` (BR-090, BR-091, BR-100). */
    public function store(StoreInventoryItemRequest $request, CreateInventoryItem $create): JsonResponse
    {
        return $this->respond($create($request->fields(), $request->initialQuantity(), $this->user($request)), 201);
    }

    /** `PATCH /api/admin/inventory/items/{id}` (BR-090, BR-097, BR-100). */
    public function update(UpdateInventoryItemRequest $request, InventoryItem $item, UpdateInventoryItem $update): JsonResponse
    {
        return $this->respond($update($item, $request->changes(), $request->version(), $this->user($request)));
    }

    /** `POST /api/admin/inventory/items/{id}/deactivate` (BR-096). */
    public function deactivate(Request $request, InventoryItem $item, DeactivateInventoryItem $deactivate): JsonResponse
    {
        Gate::authorize('manage', $item);

        return $this->respond($deactivate($item, $this->user($request)));
    }

    /** `POST /api/admin/inventory/items/{id}/reactivate`. */
    public function reactivate(Request $request, InventoryItem $item, ReactivateInventoryItem $reactivate): JsonResponse
    {
        Gate::authorize('manage', $item);

        return $this->respond($reactivate($item, $this->user($request)));
    }

    /** `DELETE /api/admin/inventory/items/{id}` (BR-102). */
    public function destroy(Request $request, InventoryItem $item, DeleteInventoryItem $delete): Response
    {
        Gate::authorize('manage', $item);

        $delete($item, $this->user($request));

        return response()->noContent();
    }

    private function respond(InventoryItem $item, int $status = 200): JsonResponse
    {
        $item->load(['createdBy:id,name,is_active', 'updatedBy:id,name,is_active']);

        return response()->json(['data' => (new InventoryItemDetailResource($item))->resolve()], $status);
    }

    private function user(Request $request): User
    {
        $user = $request->user();

        if (! $user instanceof User) {
            throw new AuthenticationException;
        }

        return $user;
    }
}
