<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Support;

use App\Modules\Inventory\Models\InventoryItem;
use App\Shared\Logging\PiiScrubber;
use BackedEnum;

/**
 * Os campos editáveis de um item e a diferença entre dois momentos dele: `{campo: {before, after}}`, com os enums crus
 * (a tela traduz). É o que vai para o histórico (FR-018) e, numa versão sem o texto livre, para a auditoria.
 */
final class ItemChanges
{
    /** A quantidade não está aqui: ela só muda por movimentação (BR-091). */
    public const FIELDS = [
        'name', 'category', 'kind', 'unit', 'location', 'minimum_quantity', 'conservation_state', 'notes',
    ];

    /** @return array<string, int|string|null> os campos editáveis do item, como estão agora */
    public static function snapshot(InventoryItem $item): array
    {
        $values = [];

        foreach (self::FIELDS as $field) {
            $value = $item->getAttribute($field);
            $values[$field] = $value instanceof BackedEnum ? $value->value : $value;
        }

        return $values;
    }

    /**
     * @param  array<string, int|string|null>  $before
     * @param  array<string, int|string|null>  $after
     * @return array<string, array{before: int|string|null, after: int|string|null}> só os campos que mudaram
     */
    public static function between(array $before, array $after): array
    {
        $changes = [];

        foreach (self::FIELDS as $field) {
            if (($before[$field] ?? null) !== ($after[$field] ?? null)) {
                $changes[$field] = ['before' => $before[$field] ?? null, 'after' => $after[$field] ?? null];
            }
        }

        return $changes;
    }

    /**
     * Os valores para `audit_logs`: o nome entra como `label` (a auditoria trata `name` como dado pessoal), as
     * observações ficam de fora e um texto parecido com telefone ou e-mail é mascarado antes de chegar lá.
     *
     * @param  array<string, int|string|null>  $values
     * @return array<string, int|string|null>
     */
    public static function forAudit(array $values): array
    {
        $audit = [];

        foreach ($values as $field => $value) {
            if ($field === 'notes') {
                continue;
            }

            $audit[$field === 'name' ? 'label' : $field] = is_string($value) ? PiiScrubber::scrubText($value) : $value;
        }

        return $audit;
    }
}
