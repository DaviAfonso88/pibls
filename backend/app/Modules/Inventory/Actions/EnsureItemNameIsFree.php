<?php

declare(strict_types=1);

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Models\InventoryItem;
use App\Shared\Http\BusinessRuleException;
use App\Shared\Support\TextNormalizer;
use Illuminate\Database\UniqueConstraintViolationException;

/**
 * O nome é único entre os itens, ativos e inativos, sem diferenciar maiúsculas, acentos e espaços (BR-090). Conferido
 * antes de gravar, para devolver a mensagem certa; o índice `uq_inventory_items_name` segue como garantia contra duas
 * requisições ao mesmo tempo.
 */
final class EnsureItemNameIsFree
{
    /** A forma gravada em `name_normalized` (a transliteração pode alongar o texto além da coluna). */
    public static function normalize(string $name): string
    {
        return mb_substr(TextNormalizer::normalize($name), 0, 120);
    }

    public function __invoke(string $name, ?int $ignoreItemId = null): void
    {
        $existing = InventoryItem::query()
            ->where('name_normalized', self::normalize($name))
            ->when($ignoreItemId !== null, fn ($query) => $query->whereKeyNot($ignoreItemId))
            ->first(['id', 'is_active']);

        if ($existing !== null) {
            throw self::duplicate($existing->is_active);
        }
    }

    /**
     * Roda a gravação e transforma a violação do índice único (corrida entre duas requisições) no mesmo 409.
     *
     * @template T
     *
     * @param  callable(): T  $save
     * @return T
     */
    public function guard(string $name, ?int $ignoreItemId, callable $save): mixed
    {
        try {
            return $save();
        } catch (UniqueConstraintViolationException) {
            $this($name, $ignoreItemId);

            throw self::duplicate(true);
        }
    }

    /** Com o item existente inativo, a resposta diz isso, para a tela oferecer o caminho até ele. */
    private static function duplicate(bool $existingIsActive): BusinessRuleException
    {
        $message = __('business.BR-090.'.($existingIsActive ? 0 : 1));

        return new BusinessRuleException(
            'DUPLICATE_ITEM_NAME',
            $message,
            $existingIsActive ? [] : [['field' => 'name', 'code' => 'ITEM_INACTIVE', 'message' => $message]],
        );
    }
}
