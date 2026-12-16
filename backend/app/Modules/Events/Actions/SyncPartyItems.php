<?php

declare(strict_types=1);

namespace App\Modules\Events\Actions;

use App\Modules\Events\Models\Event;
use App\Modules\Events\Models\PartyItem;
use App\Modules\Events\ValueObjects\PartyItemList;
use App\Shared\Http\BusinessRuleException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Deixa os itens da confraternização iguais à lista enviada pelo painel (ADR-031): altera os que vieram com `id`, cria os
 * novos e apaga os que saíram. Um item já escolhido por alguma inscrição não sai da lista (BR-107): o vínculo é pelo `id`,
 * então renomear é livre. Diminuir o total abaixo do que já foi escolhido é permitido: o estoque mostra o excedente.
 *
 * Roda dentro da transação de quem salva o evento, com a linha do evento travada, a mesma trava das inscrições.
 */
final class SyncPartyItems
{
    /** @return bool se algum item mudou */
    public function __invoke(Event $event, PartyItemList $list): bool
    {
        /** @var array<int, PartyItem> $current */
        $current = $event->partyItems()->get()->keyBy('id')->all();
        $kept = [];

        foreach ($list->items as $index => $row) {
            if ($row['id'] !== null) {
                if (! isset($current[$row['id']])) {
                    throw ValidationException::withMessages(["party_items.{$index}.name" => ['Item inválido. Recarregue a página.']]);
                }
                $kept[$row['id']] = true;
            }
        }

        $removed = array_diff_key($current, $kept);
        $this->assertNotChosen($removed);

        $changed = $removed !== [];
        if ($removed !== []) {
            PartyItem::query()->whereKey(array_keys($removed))->delete();
        }

        // O que cada item que fica tinha antes, para saber se a lista mudou
        $before = [];
        foreach (array_intersect_key($current, $kept) as $id => $item) {
            $before[$id] = [$item->name, $item->category, $item->quantity, $item->position];
        }

        // Dois passos para trocar nomes entre itens ("A" e "B") sem bater na constraint única: primeiro um nome provisório
        foreach ($list->items as $row) {
            $item = $row['id'] === null ? null : $current[$row['id']];
            if ($item !== null && $item->name !== $row['name']) {
                $item->forceFill(['name' => "#{$item->id}"])->save();
            }
        }

        foreach ($list->items as $index => $row) {
            $item = $row['id'] === null ? new PartyItem(['event_id' => $event->getKey()]) : $current[$row['id']];
            $item->fill([
                'name' => $row['name'],
                'category' => $row['category'],
                'quantity' => $row['quantity'],
                'position' => $index,
            ]);

            if (! $item->exists) {
                $changed = true;
            } elseif ($before[$item->id] !== [$item->name, $item->category, $item->quantity, $item->position]) {
                $changed = true;
            }

            if (! $item->exists || $item->isDirty()) {
                $item->save();
            }
        }

        $event->unsetRelation('partyItems');

        return $changed;
    }

    /**
     * BR-107: o item que alguma inscrição escolheu não pode sair da lista.
     *
     * @param  array<int, PartyItem>  $removed
     */
    private function assertNotChosen(array $removed): void
    {
        if ($removed === []) {
            return;
        }

        $chosen = DB::table('event_registration_items')->whereIn('item_id', array_keys($removed))->distinct()->pluck('item_id')->all();

        if ($chosen === []) {
            return;
        }

        $names = array_map(fn (int|string $id): string => $removed[(int) $id]->name, $chosen);

        throw new BusinessRuleException(
            'PARTY_ITEM_IN_USE',
            str_replace('{itens}', implode(', ', $names), __('business.BR-107')),
            array_map(fn (int|string $id): array => ['field' => 'party_items', 'code' => (string) $id, 'message' => $removed[(int) $id]->name], $chosen),
        );
    }
}
