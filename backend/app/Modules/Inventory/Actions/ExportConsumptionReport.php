<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Enums\InventoryCategory;
use App\Modules\Inventory\Enums\InventoryItemKind;
use App\Modules\Inventory\Support\ConsumptionExport;
use App\Modules\Inventory\Support\ConsumptionPeriod;
use App\Modules\Platform\Audit\AuditAction;
use App\Modules\Platform\Audit\AuditLogger;

/**
 * Prepara a planilha do relatório de consumo e registra a exportação na auditoria (`inventory.exported`, FR-025), com o
 * período, os filtros e a quantidade de linhas.
 */
final class ExportConsumptionReport
{
    public function __construct(
        private readonly ConsumptionReport $report,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * @param  array{period: ConsumptionPeriod, category: InventoryCategory|null, kind: InventoryItemKind|null}  $filters
     */
    public function __invoke(array $filters): ConsumptionExport
    {
        $rows = ($this->report)($filters);

        $this->audit->record(AuditAction::InventoryExported, 'inventory_item', null, [
            'report' => 'consumption',
            'count' => count($rows),
            'year' => $filters['period']->year,
            'months' => $filters['period']->months,
            'category' => $filters['category']?->value,
            'kind' => $filters['kind']?->value,
        ]);

        return new ConsumptionExport($filters['period'], $rows);
    }
}
