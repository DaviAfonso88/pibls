<?php

declare(strict_types=1);

// Volume do SC-006 (spec 002, T100): 2.000 itens e 50.000 movimentações FICTÍCIAS, geradas pelas factories.
//
// Roda SÓ num banco descartável chamado `pibls_load` (o script recusa qualquer outro), nunca no banco de desenvolvimento,
// na homologação ou na produção: os itens e o histórico do estoque não podem ser apagados pelo painel.
//
//   docker compose exec -T mysql mysql -uroot -proot -e "CREATE DATABASE pibls_load CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; GRANT ALL PRIVILEGES ON pibls_load.* TO 'pibls_app'@'%';"
//   docker compose exec -T -e DB_DATABASE=pibls_load app php artisan migrate --force
//   docker compose exec -T -e DB_DATABASE=pibls_load app php artisan db:seed --class=LocalDevelopmentSeeder
//   docker compose exec -T -e DB_DATABASE=pibls_load app php -d memory_limit=1G < load/inventory-seed.php
//
// Depois da medição: DROP DATABASE pibls_load;

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Enums\InventoryHistoryKind;
use App\Modules\Inventory\Models\InventoryItem;
use Database\Factories\InventoryHistoryEntryFactory;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require '/var/www/html/vendor/autoload.php';

$app = require '/var/www/html/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

const ITEMS = 2000;
const MOVEMENTS_PER_ITEM = 25;

if (! app()->environment('local') || DB::connection()->getDatabaseName() !== 'pibls_load') {
    fwrite(STDERR, "Recusado: rode só em ambiente local e no banco pibls_load.\n");
    exit(1);
}

$actor = User::query()->where('email', 'almoxarifado@pibls.test')->firstOrFail();
$start = now()->subDays(700);
$rows = [];
$movements = 0;

DB::transaction(function () use ($actor, $start, &$rows, &$movements): void {
    for ($n = 1; $n <= ITEMS; $n++) {
        $factory = InventoryItem::factory();
        if ($n % 5 === 0) {
            $factory = $factory->patrimonio();
        }
        // Um em cada três tem estoque mínimo; parte deles fica abaixo (filtro "Repor")
        $item = $factory->create([
            'minimum_quantity' => $n % 3 === 0 ? random_int(1, 60) : null,
            'created_by' => $actor->getKey(),
        ]);

        $balance = 0;
        for ($step = 0; $step < MOVEMENTS_PER_ITEM; $step++) {
            $exit = $step > 0 && $balance > 0 && random_int(0, 1) === 1;
            $delta = $exit ? -random_int(1, $balance) : random_int(1, 20);
            $kind = match (true) {
                $step === 0 => InventoryHistoryKind::SaldoInicial,
                $exit => InventoryHistoryKind::Saida,
                default => InventoryHistoryKind::Entrada,
            };

            /** @var InventoryHistoryEntryFactory $entry */
            $entry = InventoryHistoryEntryFactory::new()->movement($kind, $delta, $balance);
            $rows[] = [
                ...$entry->raw(['item_id' => $item->getKey(), 'actor_user_id' => $actor->getKey()]),
                'kind' => $kind->value,
                'created_at' => $start->copy()->addMinutes($step * 40_000 + $n),
            ];
            $balance += $delta;
            $movements++;
        }

        $item->forceFill(['quantity' => $balance, 'last_movement_at' => now()])->save();

        if (count($rows) >= 1000) {
            DB::table('inventory_history')->insert($rows);
            $rows = [];
        }
    }

    if ($rows !== []) {
        DB::table('inventory_history')->insert($rows);
    }
});

printf(
    "itens: %d (abaixo do mínimo: %d); movimentações: %d\n",
    InventoryItem::query()->count(),
    InventoryItem::query()->needingRestock()->count(),
    DB::table('inventory_history')->whereNotNull('quantity_delta')->count(),
);
