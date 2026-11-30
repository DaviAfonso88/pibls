<?php

declare(strict_types=1);

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Models\InventoryItem;
use Illuminate\Process\Pool;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;

/*
| Saldo sob concorrência (spec 002, SC-005; BR-093). Processos PHP de verdade, cada um com a sua conexão ao MySQL,
| registram saídas no mesmo instante: o bloqueio da linha do item (`SELECT … FOR UPDATE`) decide.
|
| Os dados são gravados (commit) por uma segunda conexão, porque os processos filhos não enxergam o que está dentro da
| transação do teste, e removidos no fim.
*/

beforeEach(function () {
    config(['database.connections.committed' => config('database.connections.mysql')]);
});

afterEach(function () {
    $db = DB::connection('committed');
    $db->table('inventory_history')->where('item_id', $this->itemId)->delete();
    $db->table('inventory_items')->where('id', $this->itemId)->delete();
    $db->table('users')->where('id', $this->userId)->delete();
    DB::purge('committed');
});

it('BR-093 nunca deixa o saldo negativo com 10 saídas simultâneas', function () {
    $this->userId = User::factory()->connection('committed')->create()->getKey();
    $this->itemId = InventoryItem::factory()->connection('committed')->create([
        'created_by' => $this->userId,
        'quantity' => 3,
    ])->getKey();
    DB::connection('committed')->table('inventory_history')->insert([
        'item_id' => $this->itemId, 'kind' => 'SALDO_INICIAL', 'quantity_delta' => 3, 'balance_before' => 0,
        'balance_after' => 3, 'actor_user_id' => $this->userId, 'created_at' => now(),
    ]);

    $at = microtime(true) + 4; // dá tempo de todos os processos subirem a aplicação
    $env = [
        'APP_ENV' => 'testing',
        'DB_DATABASE' => (string) config('database.connections.mysql.database'),
        'QUEUE_CONNECTION' => 'sync',
        'MAIL_MAILER' => 'array',
        'CACHE_STORE' => 'array',
        'SESSION_DRIVER' => 'array',
        'LOG_CHANNEL' => 'null',
        'SENTRY_LARAVEL_DSN' => '',
    ];
    $command = [PHP_BINARY, base_path('tests/Support/inventory-withdraw.php'), (string) $this->itemId, (string) $this->userId, '1', (string) $at];

    $results = Process::pool(function (Pool $pool) use ($command, $env) {
        foreach (range(1, 10) as $index) {
            $pool->as((string) $index)->timeout(60)->env($env)->path(base_path())->command($command);
        }
    })->start()->wait();

    $outputs = array_map(fn ($result) => trim($result->output()).trim($result->errorOutput()), array_values(iterator_to_array($results)));
    $db = DB::connection('committed');

    expect(array_count_values($outputs))->toEqual(['created' => 3, 'INSUFFICIENT_STOCK' => 7])
        ->and((int) $db->table('inventory_items')->where('id', $this->itemId)->value('quantity'))->toBe(0)
        ->and((int) $db->table('inventory_history')->where('item_id', $this->itemId)->sum('quantity_delta'))->toBe(0)
        ->and($db->table('inventory_history')->where('item_id', $this->itemId)->where('kind', 'SAIDA')->orderBy('id')->pluck('balance_after')->map(fn ($v) => (int) $v)->all())->toBe([2, 1, 0]);
})->group('concurrency');
