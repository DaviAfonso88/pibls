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
 * `PATCH /api/admin/inventory/items/{id}`: os mesmos campos do cadastro, todos opcionais, e a versão lida (BR-097). A
 * quantidade não pode vir: só muda por movimentação (BR-091).
 */
final class UpdateInventoryItemRequest extends FormRequest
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

        foreach (array_keys($rules) as $field) {
            array_unshift($rules[$field], ...(in_array($field, InventoryItemRules::REQUIRED, true) ? ['sometimes', 'required'] : ['sometimes']));
        }

        return [...$rules, 'version' => ['required', 'integer', 'min:1']];
    }

    /**
     * @return list<Closure(Validator): void>
     */
    public function after(): array
    {
        return [
            // Fora das `rules()` para o contrato da API não anunciar campos que a rota recusa
            function (Validator $validator): void {
                foreach (['quantity', 'initial_quantity'] as $field) {
                    if ($this->exists($field)) {
                        $validator->errors()->add($field, __('validation.missing', ['attribute' => __("validation.attributes.{$field}")]));
                    }
                }
            },
            function (Validator $validator): void {
                $item = $this->route('item');
                $kind = $this->input('kind') ?? ($item instanceof InventoryItem ? $item->kind->value : null);

                InventoryItemRules::refuseConservationOfConsumable($validator, $this->input('conservation_state'), $kind);
            },
        ];
    }

    /**
     * @return array<string, mixed> só os campos enviados
     */
    public function changes(): array
    {
        $changes = [];

        if ($this->exists('name')) {
            $changes['name'] = (string) $this->input('name');
        }

        if ($this->exists('category')) {
            $changes['category'] = InventoryCategory::from((string) $this->input('category'));
        }

        if ($this->exists('kind')) {
            $changes['kind'] = InventoryItemKind::from((string) $this->input('kind'));
        }

        if ($this->exists('unit')) {
            $changes['unit'] = InventoryUnit::from((string) $this->input('unit'));
        }

        foreach (['location', 'notes'] as $field) {
            if ($this->exists($field)) {
                $changes[$field] = $this->filled($field) ? (string) $this->input($field) : null;
            }
        }

        if ($this->exists('minimum_quantity')) {
            $changes['minimum_quantity'] = $this->filled('minimum_quantity') ? $this->integer('minimum_quantity') : null;
        }

        if ($this->exists('conservation_state')) {
            $changes['conservation_state'] = $this->filled('conservation_state')
                ? ConservationState::from((string) $this->input('conservation_state'))
                : null;
        }

        return $changes;
    }

    public function version(): int
    {
        return $this->integer('version');
    }
}
