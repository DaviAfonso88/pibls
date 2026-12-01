<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Enums\InventoryCategory;
use App\Modules\Inventory\Enums\InventoryItemKind;
use App\Modules\Inventory\Models\InventoryItem;
use App\Shared\Support\TextNormalizer;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;

/**
 * A lista de itens do painel (CAP-21; FR-010, FR-021): por nome, com busca que ignora maiúsculas e acentos e filtros por
 * categoria, tipo, local, situação (por padrão, só os ativos) e selo "Repor".
 */
final class ListInventoryItems
{
    public const DEFAULT_PER_PAGE = 25;

    /**
     * @param  array{q: string|null, category: InventoryCategory|null, kind: InventoryItemKind|null, location: string|null, status: string, below_minimum: bool}  $filters  `status`: `active`, `inactive` ou `all`
     * @return LengthAwarePaginator<int, InventoryItem>
     */
    public function __invoke(array $filters, int $page, int $perPage): LengthAwarePaginator
    {
        return $this->query($filters)->orderBy('name_normalized')->orderBy('id')->paginate(perPage: $perPage, page: $page);
    }

    /**
     * Os itens que passam nos filtros, sem ordenação: a mesma seleção da lista e da planilha.
     *
     * @param  array{q: string|null, category: InventoryCategory|null, kind: InventoryItemKind|null, location: string|null, status: string, below_minimum: bool}  $filters
     * @return Builder<InventoryItem>
     */
    public function query(array $filters): Builder
    {
        $query = InventoryItem::query();

        if ($filters['status'] !== 'all') {
            $query->where('is_active', $filters['status'] === 'active');
        }

        $term = TextNormalizer::normalize((string) $filters['q']);
        if ($term !== '') {
            // `%` e `_` digitados são texto, não curinga
            $query->where('name_normalized', 'like', '%'.addcslashes($term, '\\%_').'%');
        }

        if ($filters['category'] !== null) {
            $query->where('category', $filters['category']->value);
        }

        if ($filters['kind'] !== null) {
            $query->where('kind', $filters['kind']->value);
        }

        if ($filters['location'] !== null) {
            $query->where('location', $filters['location']);
        }

        if ($filters['below_minimum']) {
            $query->needingRestock();
        }

        return $query;
    }

    /** @return list<string> os locais já usados por qualquer item, em ordem alfabética (opções do filtro e do formulário) */
    public function locations(): array
    {
        return InventoryItem::query()
            ->whereNotNull('location')
            ->distinct()
            ->orderBy('location')
            ->pluck('location')
            ->map(fn (mixed $location) => (string) $location)
            ->values()
            ->all();
    }
}
