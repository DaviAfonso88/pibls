<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Inventory\Enums\InventoryHistoryKind;
use App\Modules\Inventory\Models\InventoryItem;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/**
 * `POST /api/admin/inventory/items/{id}/movements`: entrada e saída mandam `quantity`; o ajuste manda a quantidade
 * contada e o motivo (BR-092, BR-094). O saldo é conferido na Action, sob bloqueio (BR-093).
 */
final class RecordMovementRequest extends FormRequest
{
    public function authorize(): bool
    {
        Gate::authorize('manage', InventoryItem::class);

        return true;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        $max = 'max:'.InventoryItemRules::MAX_QUANTITY;

        return [
            'type' => ['required', Rule::enum(InventoryHistoryKind::class)->only([
                InventoryHistoryKind::Entrada, InventoryHistoryKind::Saida, InventoryHistoryKind::Ajuste,
            ])],
            'quantity' => ['exclude_if:type,AJUSTE', 'required', 'integer', 'min:1', $max],
            'counted_quantity' => ['exclude_unless:type,AJUSTE', 'required', 'integer', 'min:0', $max],
            'note' => ['required_if:type,AJUSTE', 'nullable', 'string', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        $positive = __('business.BR-092')[0];
        [$tooLong, $adjustmentNote] = __('business.BR-094');

        return [
            'quantity.required' => $positive,
            'quantity.integer' => $positive,
            'quantity.min' => $positive,
            'note.max' => $tooLong,
            'note.required_if' => $adjustmentNote,
        ];
    }

    public function kind(): InventoryHistoryKind
    {
        return InventoryHistoryKind::from((string) $this->input('type'));
    }

    /** A quantidade movimentada; no ajuste, a quantidade contada. */
    public function amount(): int
    {
        return $this->integer($this->kind() === InventoryHistoryKind::Ajuste ? 'counted_quantity' : 'quantity');
    }

    public function note(): ?string
    {
        return $this->filled('note') ? (string) $this->input('note') : null;
    }
}
