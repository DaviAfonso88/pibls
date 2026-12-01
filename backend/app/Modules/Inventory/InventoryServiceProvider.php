<?php

declare(strict_types=1);

namespace App\Modules\Inventory;

use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Policies\InventoryItemPolicy;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;

/**
 * Almoxarifado: os materiais e o patrimônio da igreja (spec 002, ADR-029). Depende só de Access e de Platform.
 */
final class InventoryServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Gate::policy(InventoryItem::class, InventoryItemPolicy::class);
    }
}
