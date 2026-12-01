<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Inventory\Enums\InventoryCategory;
use App\Modules\Inventory\Enums\InventoryItemKind;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Support\ConsumptionPeriod;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/**
 * `GET /api/admin/inventory/consumption` e a planilha dele: ano, meses, categoria e tipo. Consultar é `estoque.read`
 * ou `estoque.write`.
 */
final class ConsumptionReportRequest extends FormRequest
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
            'year' => ['nullable', 'integer', 'min:2000', 'max:2100'],
            'months' => ['nullable', 'array', 'max:12'],
            'months.*' => ['integer', 'between:1,12'],
            'category' => ['nullable', Rule::enum(InventoryCategory::class)],
            'kind' => ['nullable', Rule::enum(InventoryItemKind::class)],
        ];
    }

    /**
     * Sem ano, o atual (em Brasília); sem meses, o ano inteiro.
     *
     * @return array{period: ConsumptionPeriod, category: InventoryCategory|null, kind: InventoryItemKind|null}
     */
    public function filters(): array
    {
        $now = CarbonImmutable::now(ConsumptionPeriod::TIMEZONE);
        $months = $this->input('months');

        return [
            'period' => ConsumptionPeriod::of(
                $this->filled('year') ? $this->integer('year') : $now->year,
                is_array($months) ? array_values(array_map(intval(...), $months)) : [],
                $now,
            ),
            'category' => $this->filled('category') ? InventoryCategory::from((string) $this->input('category')) : null,
            'kind' => $this->filled('kind') ? InventoryItemKind::from((string) $this->input('kind')) : null,
        ];
    }
}
