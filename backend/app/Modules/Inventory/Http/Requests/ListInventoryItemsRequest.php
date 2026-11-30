<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Inventory\Enums\InventoryCategory;
use App\Modules\Inventory\Enums\InventoryItemKind;
use App\Modules\Inventory\Models\InventoryItem;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/**
 * `GET /api/admin/inventory/items`: busca, filtros e paginação. Consultar é `estoque.read` ou `estoque.write`.
 */
final class ListInventoryItemsRequest extends FormRequest
{
    public function authorize(): bool
    {
        Gate::authorize('viewAny', InventoryItem::class);

        return true;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'q' => ['nullable', 'string', 'max:120'],
            'category' => ['nullable', Rule::enum(InventoryCategory::class)],
            'kind' => ['nullable', Rule::enum(InventoryItemKind::class)],
            'location' => ['nullable', 'string', 'max:120'],
            'status' => ['nullable', Rule::in(['active', 'inactive', 'all'])],
            'page' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ];
    }

    /**
     * @return array{q: string|null, category: InventoryCategory|null, kind: InventoryItemKind|null, location: string|null, status: string}
     */
    public function filters(): array
    {
        return [
            'q' => $this->filled('q') ? (string) $this->input('q') : null,
            'category' => $this->filled('category') ? InventoryCategory::from((string) $this->input('category')) : null,
            'kind' => $this->filled('kind') ? InventoryItemKind::from((string) $this->input('kind')) : null,
            'location' => $this->filled('location') ? (string) $this->input('location') : null,
            'status' => $this->filled('status') ? (string) $this->input('status') : 'active',
        ];
    }
}
