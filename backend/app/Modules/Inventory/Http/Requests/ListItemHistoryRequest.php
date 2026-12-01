<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Inventory\Models\InventoryItem;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

/**
 * `GET /api/admin/inventory/items/{id}/history`: a paginação. Consultar é `estoque.read` ou `estoque.write`.
 */
final class ListItemHistoryRequest extends FormRequest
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
            'page' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ];
    }
}
