<?php

declare(strict_types=1);

namespace App\Modules\Events\Http\Requests;

use App\Modules\Events\Actions\AdjustPartyStock;
use App\Modules\Events\Models\Event;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/**
 * `POST /api/admin/events/{id}/party-items/{itemId}/stock` ("Reabastecer", ADR-031): acrescentar ou retirar unidades de um
 * item. Quem altera o evento pode (`EventPolicy::manage`); evento que não é confraternização não tem estoque (404).
 */
final class AdjustPartyStockRequest extends FormRequest
{
    public function authorize(): bool
    {
        $event = $this->route('event');
        Gate::authorize('manage', $event);

        abort_unless($event instanceof Event && $event->isParty(), 404);

        return true;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'operation' => ['required', Rule::in(['ADD', 'REMOVE'])],
            'units' => ['required', 'integer', 'min:1', 'max:'.AdjustPartyStock::MAX_UNITS],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'operation.required' => 'Escolha se vai acrescentar ou retirar.',
            'operation.in' => 'Escolha se vai acrescentar ou retirar.',
            'units.*' => 'Informe de 1 a 999 unidades.',
        ];
    }

    public function removes(): bool
    {
        return $this->input('operation') === 'REMOVE';
    }
}
