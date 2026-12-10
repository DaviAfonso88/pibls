<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Policies;

use App\Modules\Access\Authorization\PermissionGate;
use App\Modules\Access\Authorization\PermissionKey;
use App\Modules\Access\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Quem pode ver e mexer no estoque (CAP-21, FR-001, ADR-029). Consultar é `estoque.read` ou `estoque.write` (quem
 * gerencia também consulta); gerenciar é só `estoque.write`. Não há escopo por item: sem a permissão, 403.
 */
final class InventoryItemPolicy
{
    public function __construct(private readonly PermissionGate $gate) {}

    /** Lista, resumo, movimentações e exportação. */
    public function viewAny(User $user): Response
    {
        return $this->canConsult($user);
    }

    /** Um item e o histórico dele. */
    public function view(User $user): Response
    {
        return $this->canConsult($user);
    }

    /** Cadastrar, editar, desativar, reativar, excluir e movimentar. */
    public function manage(User $user): Response
    {
        return $this->gate->allows($user, PermissionKey::EstoqueWrite)
            ? Response::allow()
            : Response::deny(__('errors.forbidden'));
    }

    private function canConsult(User $user): Response
    {
        return $this->gate->allows($user, PermissionKey::EstoqueRead)
            || $this->gate->allows($user, PermissionKey::EstoqueWrite)
            ? Response::allow()
            : Response::deny(__('errors.forbidden'));
    }
}
