<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Http\Controllers;

use App\Modules\Inventory\Actions\ConsumptionReport;
use App\Modules\Inventory\Actions\ExportConsumptionReport;
use App\Modules\Inventory\Http\Requests\ConsumptionReportRequest;
use App\Modules\Inventory\Http\Resources\ConsumptionRowResource;
use App\Modules\Inventory\Support\ConsumptionRow;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * O relatório de consumo do almoxarifado (CAP-21): só consulta, para `estoque.read` ou `estoque.write`.
 */
final class AdminInventoryConsumptionController
{
    /** `GET /api/admin/inventory/consumption`: quanto se usou de cada item nos meses escolhidos (BR-101). */
    public function index(ConsumptionReportRequest $request, ConsumptionReport $report): JsonResponse
    {
        $filters = $request->filters();
        $rows = $report($filters);

        return response()->json([
            'data' => ConsumptionRowResource::collection($rows)->resolve($request),
            'meta' => [
                'year' => $filters['period']->year,
                'months' => $filters['period']->months,
                'whole_year' => $filters['period']->wholeYear,
                'years' => $report->years(CarbonImmutable::now()),
                'withdrawals' => array_sum(array_map(fn (ConsumptionRow $row): int => $row->withdrawals, $rows)),
            ],
        ]);
    }

    /** `GET /api/admin/inventory/consumption/export.csv`: o mesmo relatório em planilha (FR-027). */
    public function export(ConsumptionReportRequest $request, ExportConsumptionReport $export): StreamedResponse
    {
        $csv = $export($request->filters());

        return response()->stream(function () use ($csv): void {
            foreach ($csv->lines() as $line) {
                echo $line;
            }
        }, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$csv->filename().'"',
            'Cache-Control' => 'no-store',
            'X-Accel-Buffering' => 'no',
        ]);
    }
}
