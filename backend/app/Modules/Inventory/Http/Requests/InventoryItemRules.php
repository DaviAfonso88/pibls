<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Inventory\Enums\ConservationState;
use App\Modules\Inventory\Enums\InventoryCategory;
use App\Modules\Inventory\Enums\InventoryItemKind;
use App\Modules\Inventory\Enums\InventoryUnit;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * As regras dos campos de um item, iguais no cadastro e na alteração (data-model da spec 002 → Validação dos campos).
 */
final class InventoryItemRules
{
    public const MAX_QUANTITY = 999_999;

    /** @var list<string> campos que não aceitam nulo */
    public const REQUIRED = ['name', 'category', 'kind', 'unit'];

    /**
     * @return array<string, array<int, mixed>>
     */
    public static function fields(): array
    {
        return [
            'name' => ['string', 'min:2', 'max:120'],
            'category' => [Rule::enum(InventoryCategory::class)],
            'kind' => [Rule::enum(InventoryItemKind::class)],
            'unit' => [Rule::enum(InventoryUnit::class)],
            'location' => ['nullable', 'string', 'max:120'],
            'minimum_quantity' => ['nullable', 'integer', 'min:0', 'max:'.self::MAX_QUANTITY],
            'conservation_state' => ['nullable', Rule::enum(ConservationState::class)],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /** O nome com os espaços colapsados, para o tamanho valer sobre o que será gravado. */
    public static function squishedName(mixed $name): mixed
    {
        return is_string($name) ? Str::squish($name) : $name;
    }

    /** BR-100: estado de conservação enviado para o que é (ou vai ser) material de consumo. */
    public static function refuseConservationOfConsumable(Validator $validator, mixed $state, mixed $kind): void
    {
        if ($state !== null && $kind === InventoryItemKind::Consumo->value) {
            $validator->errors()->add('conservation_state', __('business.BR-100'));
        }
    }
}
