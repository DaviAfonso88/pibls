<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Enums\InventoryCategory;
use App\Modules\Inventory\Enums\InventoryHistoryKind;
use App\Modules\Inventory\Enums\InventoryItemKind;
use App\Modules\Inventory\Models\InventoryHistoryEntry;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Support\ConsumptionPeriod;
use App\Modules\Inventory\Support\ConsumptionRow;
use Carbon\CarbonImmutable;

/**
 * Quanto se usou de cada item nos meses escolhidos (CAP-21; FR-026): a soma das saídas registradas (BR-101). Entradas,
 * saldo inicial e ajustes de contagem não são consumo. Só aparece o item que teve saída no período, mesmo que hoje
 * esteja inativo. Não pagina: o relatório é o fechamento do período inteiro.
 */
final class ConsumptionReport
{
    /**
     * @param  array{period: ConsumptionPeriod, category: InventoryCategory|null, kind: InventoryItemKind|null}  $filters
     * @return list<ConsumptionRow> por categoria (na ordem das telas) e depois por nome
     */
    public function __invoke(array $filters): array
    {
        $period = $filters['period'];
        $used = $this->usedByItem($period);

        if ($used === []) {
            return [];
        }

        $query = InventoryItem::query()->whereKey(array_keys($used));

        if ($filters['category'] !== null) {
            $query->where('category', $filters['category']);
        }

        if ($filters['kind'] !== null) {
            $query->where('kind', $filters['kind']);
        }

        $categories = array_flip(array_column(InventoryCategory::cases(), 'value'));

        $rows = [];

        // A ordenação do PHP é estável: dentro da categoria, continua a ordem por nome
        $items = $query->orderBy('name_normalized')
            ->get()
            ->sortBy(fn (InventoryItem $item): int => $categories[$item->category->value]);

        foreach ($items as $item) {
            $byMonth = [];

            foreach ($period->months as $month) {
                $byMonth[$month] = $used[$item->id]['months'][$month] ?? 0;
            }

            $rows[] = new ConsumptionRow($item, $byMonth, $used[$item->id]['withdrawals']);
        }

        return $rows;
    }

    /** @return list<int> do ano atual até o da primeira saída registrada, do mais recente para o mais antigo */
    public function years(CarbonImmutable $now): array
    {
        $current = $now->setTimezone(ConsumptionPeriod::TIMEZONE)->year;
        $first = InventoryHistoryEntry::query()->where('kind', InventoryHistoryKind::Saida)->min('created_at');
        $oldest = is_string($first)
            ? CarbonImmutable::parse($first, 'UTC')->setTimezone(ConsumptionPeriod::TIMEZONE)->year
            : $current;

        return range($current, min($oldest, $current));
    }

    /**
     * Uma consulta por mês, com o intervalo em UTC: o mês segue Brasília sem depender das tabelas de fuso do MySQL da
     * hospedagem, e cada uma usa o índice por tipo e data.
     *
     * @return array<int, array{months: array<int, int>, withdrawals: int}> por id do item
     */
    private function usedByItem(ConsumptionPeriod $period): array
    {
        $used = [];

        foreach ($period->months as $month) {
            $totals = InventoryHistoryEntry::query()
                ->toBase()
                ->selectRaw('item_id, SUM(quantity_delta) as delta, COUNT(*) as withdrawals')
                ->where('kind', InventoryHistoryKind::Saida->value)
                ->where('created_at', '>=', $period->startOf($month))
                ->where('created_at', '<', $period->endOf($month))
                ->groupBy('item_id')
                ->get();

            foreach ($totals as $total) {
                $id = (int) $total->item_id;
                $used[$id] ??= ['months' => [], 'withdrawals' => 0];
                // A saída é gravada com sinal negativo
                $used[$id]['months'][$month] = -(int) $total->delta;
                $used[$id]['withdrawals'] += (int) $total->withdrawals;
            }
        }

        return $used;
    }
}
