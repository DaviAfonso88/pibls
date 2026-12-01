<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Enums\InventoryCategory;
use App\Modules\Inventory\Enums\InventoryItemKind;
use App\Modules\Inventory\Support\InventoryItemsExport;
use App\Modules\Platform\Audit\AuditAction;
use App\Modules\Platform\Audit\AuditLogger;

/**
 * Prepara a planilha dos itens filtrados e registra a exportação na auditoria (`inventory.exported`, FR-025), com a
 * quantidade de linhas e os filtros de lista fixa; o texto buscado e o local, digitados por alguém, ficam de fora. A
 * auditoria é gravada antes de a primeira linha sair.
 */
final class ExportInventoryItems
{
    public function __construct(
        private readonly ListInventoryItems $list,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * @param  array{q: string|null, category: InventoryCategory|null, kind: InventoryItemKind|null, location: string|null, status: string, below_minimum: bool}  $filters
     */
    public function __invoke(array $filters): InventoryItemsExport
    {
        $items = $this->list->query($filters);

        $this->audit->record(AuditAction::InventoryExported, 'inventory_item', null, [
            'count' => $items->clone()->count(),
            'status' => $filters['status'],
            'category' => $filters['category']?->value,
            'kind' => $filters['kind']?->value,
            'below_minimum' => $filters['below_minimum'],
        ]);

        return new InventoryItemsExport($items);
    }
}
