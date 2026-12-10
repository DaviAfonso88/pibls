<?php

declare(strict_types=1);

use App\Modules\Access\Http\PanelMiddleware;
use App\Modules\Inventory\Http\Controllers\AdminInventoryConsumptionController;
use App\Modules\Inventory\Http\Controllers\AdminInventoryItemsController;
use App\Modules\Inventory\Http\Controllers\AdminInventoryMovementsController;
use App\Modules\Inventory\Http\Controllers\AdminInventorySummaryController;
use App\Shared\Http\RateLimiters;
use Illuminate\Support\Facades\Route;

// Carregado por routes/api.php, já sob o prefixo /api e o grupo de middleware `api`.
//
// Painel do almoxarifado (spec 002). Consultar é `estoque.read` ou `estoque.write`, conferido pela InventoryItemPolicy no
// Form Request ou no controlador (um `can:` só aceita uma chave); gerenciar exige `estoque.write` na rota (BR-076).
// Excluir só vale para item sem movimentação (BR-102); os demais se desativam (BR-096).
Route::middleware(PanelMiddleware::STACK)->prefix('admin/inventory/items')->group(function () {
    Route::get('/', [AdminInventoryItemsController::class, 'index'])->name('admin.inventory.items.index');
    Route::post('/', [AdminInventoryItemsController::class, 'store'])->middleware('can:estoque.write')->name('admin.inventory.items.store');
    // Antes de `{item}`, para o nome do arquivo nunca ser lido como um id
    Route::get('export.csv', [AdminInventoryItemsController::class, 'export'])
        ->middleware('throttle:'.RateLimiters::ADMIN_EXPORT)
        ->name('admin.inventory.items.export');
    Route::get('{item}', [AdminInventoryItemsController::class, 'show'])->whereNumber('item')->name('admin.inventory.items.show');
    Route::get('{item}/history', [AdminInventoryItemsController::class, 'history'])->whereNumber('item')->name('admin.inventory.items.history');

    Route::middleware('can:estoque.write')->whereNumber('item')->group(function () {
        Route::patch('{item}', [AdminInventoryItemsController::class, 'update'])->name('admin.inventory.items.update');
        Route::delete('{item}', [AdminInventoryItemsController::class, 'destroy'])->name('admin.inventory.items.destroy');
        Route::post('{item}/deactivate', [AdminInventoryItemsController::class, 'deactivate'])->name('admin.inventory.items.deactivate');
        Route::post('{item}/reactivate', [AdminInventoryItemsController::class, 'reactivate'])->name('admin.inventory.items.reactivate');
        Route::post('{item}/movements', [AdminInventoryMovementsController::class, 'store'])->name('admin.inventory.items.movements.store');
    });
});

Route::middleware(PanelMiddleware::STACK)->get('admin/inventory/summary', [AdminInventorySummaryController::class, 'show'])
    ->name('admin.inventory.summary');

Route::middleware(PanelMiddleware::STACK)->get('admin/inventory/movements', [AdminInventoryMovementsController::class, 'index'])
    ->name('admin.inventory.movements.index');

Route::middleware(PanelMiddleware::STACK)->prefix('admin/inventory/consumption')->group(function () {
    Route::get('/', [AdminInventoryConsumptionController::class, 'index'])->name('admin.inventory.consumption.index');
    Route::get('export.csv', [AdminInventoryConsumptionController::class, 'export'])
        ->middleware('throttle:'.RateLimiters::ADMIN_EXPORT)
        ->name('admin.inventory.consumption.export');
});
