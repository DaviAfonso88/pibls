<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Inventory\Enums\InventoryHistoryKind;
use App\Modules\Inventory\Models\InventoryItem;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/**
 * `GET /api/admin/inventory/movements`: período (dias de Brasília), tipo, item e quem registrou. Consultar é
 * `estoque.read` ou `estoque.write`.
 */
final class ListMovementsRequest extends FormRequest
{
    private const LOCAL_ZONE = 'America/Sao_Paulo';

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
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
            'type' => ['nullable', Rule::in(array_map(fn (InventoryHistoryKind $kind) => $kind->value, InventoryHistoryKind::movements()))],
            'item_id' => ['nullable', 'integer', 'min:1'],
            'actor_id' => ['nullable', 'integer', 'min:1'],
            'page' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ];
    }

    /**
     * Os dois extremos do período viram instantes em UTC: `since` é o começo do primeiro dia e `until` o começo do dia
     * seguinte ao último (que não entra).
     *
     * @return array{since: CarbonImmutable|null, until: CarbonImmutable|null, kind: InventoryHistoryKind|null, item_id: int|null, actor_id: int|null}
     */
    public function filters(): array
    {
        return [
            'since' => $this->day('from')?->utc(),
            'until' => $this->day('to')?->addDay()->utc(),
            'kind' => $this->filled('type') ? InventoryHistoryKind::from((string) $this->input('type')) : null,
            'item_id' => $this->filled('item_id') ? $this->integer('item_id') : null,
            'actor_id' => $this->filled('actor_id') ? $this->integer('actor_id') : null,
        ];
    }

    private function day(string $field): ?CarbonImmutable
    {
        return $this->filled($field)
            ? CarbonImmutable::parse((string) $this->input($field), self::LOCAL_ZONE)->startOfDay()
            : null;
    }
}
