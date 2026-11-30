<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Enums;

/** Categoria do item. A ordem é a das listas na tela. */
enum InventoryCategory: string
{
    case Escritorio = 'ESCRITORIO';
    case Descartaveis = 'DESCARTAVEIS';
    case CopaCozinha = 'COPA_COZINHA';
    case LimpezaHigiene = 'LIMPEZA_HIGIENE';
    case Mobiliario = 'MOBILIARIO';
    case SomVideoEletronicos = 'SOM_VIDEO_ELETRONICOS';
    case DecoracaoEventos = 'DECORACAO_EVENTOS';
    case FerramentasManutencao = 'FERRAMENTAS_MANUTENCAO';
    case Outros = 'OUTROS';

    public function label(): string
    {
        return match ($this) {
            self::Escritorio => 'Escritório e papelaria',
            self::Descartaveis => 'Descartáveis',
            self::CopaCozinha => 'Copa e cozinha',
            self::LimpezaHigiene => 'Limpeza e higiene',
            self::Mobiliario => 'Mobiliário',
            self::SomVideoEletronicos => 'Som, vídeo e eletrônicos',
            self::DecoracaoEventos => 'Decoração e eventos',
            self::FerramentasManutencao => 'Ferramentas e manutenção',
            self::Outros => 'Outros',
        };
    }
}
