<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Enums;

/**
 * O que aconteceu com o item: uma ocorrência de cadastro ou uma movimentação (que muda a quantidade, BR-091).
 */
enum InventoryHistoryKind: string
{
    case Cadastro = 'CADASTRO';
    case Alteracao = 'ALTERACAO';
    case Desativacao = 'DESATIVACAO';
    case Reativacao = 'REATIVACAO';
    case SaldoInicial = 'SALDO_INICIAL';
    case Entrada = 'ENTRADA';
    case Saida = 'SAIDA';
    case Ajuste = 'AJUSTE';

    public function label(): string
    {
        return match ($this) {
            self::Cadastro => 'Cadastro',
            self::Alteracao => 'Alteração',
            self::Desativacao => 'Desativação',
            self::Reativacao => 'Reativação',
            self::SaldoInicial => 'Saldo inicial',
            self::Entrada => 'Entrada',
            self::Saida => 'Saída',
            self::Ajuste => 'Ajuste de contagem',
        };
    }

    public function isMovement(): bool
    {
        return match ($this) {
            self::SaldoInicial, self::Entrada, self::Saida, self::Ajuste => true,
            self::Cadastro, self::Alteracao, self::Desativacao, self::Reativacao => false,
        };
    }

    /** @return list<self> */
    public static function movements(): array
    {
        return array_values(array_filter(self::cases(), fn (self $kind) => $kind->isMovement()));
    }
}
