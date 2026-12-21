<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Actions;

use App\Modules\Access\Models\User;
use App\Modules\Inventory\Enums\InventoryHistoryKind;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Inventory\Support\ItemChanges;
use App\Modules\Platform\Audit\AuditAction;
use App\Modules\Platform\Audit\AuditLogger;
use App\Shared\Http\BusinessRuleException;
use Illuminate\Support\Facades\DB;

/**
 * Apaga um item cadastrado por engano (CAP-21, BR-102, ADR-030): só sem entrada, saída ou ajuste, conferido sob o
 * bloqueio da linha. O saldo inicial é parte do cadastro e não impede. O histórico do item sai junto (o banco não deixa
 * o item sair antes dele), e quem excluiu fica na auditoria.
 *
 * É a única exceção à BR-098: o teste de arquitetura barra a exclusão em qualquer outro arquivo.
 */
final class DeleteInventoryItem
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function __invoke(InventoryItem $item, User $actor): void
    {
        $id = (int) $item->getKey();

        DB::transaction(function () use ($id, $actor): void {
            // A movimentação trava a mesma linha: nenhuma entra entre a conferência e a exclusão
            $item = InventoryItem::query()->lockForUpdate()->findOrFail($id);

            $moved = $item->history()
                ->whereIn('kind', [InventoryHistoryKind::Entrada, InventoryHistoryKind::Saida, InventoryHistoryKind::Ajuste])
                ->exists();

            if ($moved) {
                throw new BusinessRuleException('ITEM_HAS_MOVEMENTS', __('business.BR-102'));
            }

            $before = ItemChanges::forAudit([...ItemChanges::snapshot($item), 'quantity' => $item->quantity]);

            // Exclusão em massa, de propósito: os eventos do model barram apagar uma ocorrência por vez
            $item->history()->delete();
            $item->delete();

            $this->audit->record(
                AuditAction::InventoryItemDeleted,
                'inventory_item',
                $id,
                ['before' => $before],
                $actor->getKey(),
            );
        });
    }
}
