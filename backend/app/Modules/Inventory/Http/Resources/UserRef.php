<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Http\Resources;

use App\Modules\Access\Models\User;

/**
 * Quem fez (`UserRefWithStatus` no contrato), também quando a conta já foi desativada: a tela mostra "(inativo)".
 */
final class UserRef
{
    /**
     * @return array{id: int, name: string, is_active: bool}
     */
    public static function of(User $user): array
    {
        return ['id' => $user->id, 'name' => $user->name, 'is_active' => $user->is_active];
    }
}
