<?php

declare(strict_types=1);

namespace App\Modules\Events\Models;

use App\Modules\Events\Enums\PartyItemCategory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Um item que a confraternização precisa (ADR-031): nome, categoria e o total de unidades (`quantity`). O que resta é o
 * total menos as unidades escolhidas pelas inscrições (`event_registration_items`); "Reabastecer" muda o total.
 *
 * @property int $id
 * @property int $event_id
 * @property string $name
 * @property PartyItemCategory $category
 * @property int $quantity
 * @property int $position
 * @property Carbon|null $updated_at
 */
#[Table(name: 'event_party_items')]
#[Fillable(['event_id', 'name', 'category', 'quantity', 'position'])]
class PartyItem extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'category' => PartyItemCategory::class,
            'quantity' => 'integer',
            'position' => 'integer',
        ];
    }

    /** @return BelongsTo<Event, $this> */
    public function event(): BelongsTo
    {
        return $this->belongsTo(Event::class, 'event_id');
    }
}
