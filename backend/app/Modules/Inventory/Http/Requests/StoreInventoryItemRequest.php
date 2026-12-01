<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Inventory\Enums\ConservationState;
use App\Modules\Inventory\Enums\InventoryCategory;
use App\Modules\Inventory\Enums\InventoryItemKind;
use App\Modules\Inventory\Enums\InventoryUnit;
use App\Modules\Inventory\Models\InventoryItem;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Validator;

/**
 * `POST /api/admin/inventory/items`: os campos do item e a quantidade que existe hoje.
 */
final class StoreInventoryItemRequest extends FormRequest
{
    public function authorize(): bool
    {
        Gate::authorize('manage', InventoryItem::class);

        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->exists('name')) {
            $this->merge(['name' => InventoryItemRules::squishedName($this->input('name'))]);
        }
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        $rules = InventoryItemRules::fields();

        foreach (InventoryItemRules::REQUIRED as $field) {
            array_unshift($rules[$field], 'required');
        }

        $rules['initial_quantity'] = ['required', 'integer', 'min:0', 'max:'.InventoryItemRules::MAX_QUANTITY];

        return $rules;
    }

    /**
     * @return list<Closure(Validator): void>
     */
    public function after(): array
    {
        return [
            fn (Validator $validator) => InventoryItemRules::refuseConservationOfConsumable(
                $validator,
                $this->input('conservation_state'),
                $this->input('kind'),
            ),
        ];
    }

    /**
     * @return array{name: string, category: InventoryCategory, kind: InventoryItemKind, unit: InventoryUnit, location: string|null, minimum_quantity: int|null, conservation_state: ConservationState|null, notes: string|null}
     */
    public function fields(): array
    {
        return [
            'name' => (string) $this->input('name'),
            'category' => InventoryCategory::from((string) $this->input('category')),
            'kind' => InventoryItemKind::from((string) $this->input('kind')),
            'unit' => InventoryUnit::from((string) $this->input('unit')),
            'location' => $this->filled('location') ? (string) $this->input('location') : null,
            'minimum_quantity' => $this->filled('minimum_quantity') ? $this->integer('minimum_quantity') : null,
            'conservation_state' => $this->filled('conservation_state')
                ? ConservationState::from((string) $this->input('conservation_state'))
                : null,
            'notes' => $this->filled('notes') ? (string) $this->input('notes') : null,
        ];
    }

    public function initialQuantity(): int
    {
        return $this->integer('initial_quantity');
    }
}
