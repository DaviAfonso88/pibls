<?php

declare(strict_types=1);

/*
| Processo filho do teste de concorrência do almoxarifado (ConcurrentMovementsTest): sobe a aplicação, espera o instante
| combinado (para que todos os processos disparem juntos) e registra uma saída chamando a Action direto.
| Escreve uma linha: `created` ou o código do erro (`INSUFFICIENT_STOCK`).
|
| Uso: php inventory-withdraw.php <item-id> <user-id> <quantidade> <instante-unix-com-fração>
*/

require __DIR__.'/../../vendor/autoload.php';

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Actions\RecordMovement;
use App\Modules\Inventory\Enums\InventoryHistoryKind;
use App\Modules\Inventory\Models\InventoryItem;
use App\Shared\Http\BusinessRuleException;
use Illuminate\Contracts\Console\Kernel;

$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

[, $itemId, $userId, $quantity, $at] = $argv;

$item = InventoryItem::query()->findOrFail((int) $itemId);
$actor = User::query()->findOrFail((int) $userId);

while (microtime(true) < (float) $at) {
    usleep(200);
}

try {
    $app->make(RecordMovement::class)($item, InventoryHistoryKind::Saida, (int) $quantity, null, $actor);
    echo 'created';
} catch (BusinessRuleException $e) {
    echo $e->errorCode;
} catch (Throwable $e) {
    echo 'ERROR '.$e::class.': '.$e->getMessage();
}
