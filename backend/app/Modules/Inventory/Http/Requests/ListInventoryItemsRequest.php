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

    /** A query string traz `true` e `false` como texto; a regra `boolean` do Laravel só entende 1 e 0. */
    protected function prepareForValidation(): void
    {
        $belowMinimum = $this->query('below_minimum');

        if (is_string($belowMinimum) && in_array(strtolower($belowMinimum), ['true', 'false'], true)) {
            $this->merge(['below_minimum' => strtolower($belowMinimum) === 'true']);
        }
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
            // Só os itens com o selo "Repor" (BR-099)
            'below_minimum' => ['nullable', 'boolean'],
            'page' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ];
    }

    /**
     * @return array{q: string|null, category: InventoryCategory|null, kind: InventoryItemKind|null, location: string|null, status: string, below_minimum: bool}
     */
    public function filters(): array
    {
        return [
            'q' => $this->filled('q') ? (string) $this->input('q') : null,
            'category' => $this->filled('category') ? InventoryCategory::from((string) $this->input('category')) : null,
            'kind' => $this->filled('kind') ? InventoryItemKind::from((string) $this->input('kind')) : null,
            'location' => $this->filled('location') ? (string) $this->input('location') : null,
            'status' => $this->filled('status') ? (string) $this->input('status') : 'active',
            'below_minimum' => $this->boolean('below_minimum'),
        ];
    }
}
