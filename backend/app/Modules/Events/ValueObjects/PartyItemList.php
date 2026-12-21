<?php

declare(strict_types=1);

namespace App\Modules\Events\ValueObjects;

use App\Modules\Events\Enums\PartyItemCategory;
use App\Shared\Support\TextNormalizer;
use App\Shared\ValueObjects\InvalidValueObject;

/**
 * Os itens de uma confraternização como o painel os envia (ADR-031): até 60, nome de 1 a 60 caracteres sem repetir
 * (maiúsculas e acentos à parte, como a constraint do banco), categoria e o total de unidades que o evento precisa.
 * `id` é o do item que já existe; sem ele, o item é novo. O `reason` do erro é o caminho do campo (`party_items.2.name`).
 */
final readonly class PartyItemList
{
    public const MAX_ITEMS = 60;

    public const MAX_NAME = 60;

    public const MAX_QUANTITY = 99999;

    /**
     * @param  list<array{id: int|null, name: string, category: PartyItemCategory, quantity: int}>  $items
     */
    private function __construct(public array $items) {}

    /**
     * @param  array<array-key, mixed>  $rows
     *
     * @throws InvalidValueObject
     */
    public static function from(array $rows): self
    {
        if (count($rows) > self::MAX_ITEMS) {
            throw new InvalidValueObject('party_items', 'Cadastre no máximo 60 itens.');
        }

        $items = [];
        $names = [];

        foreach (array_values($rows) as $index => $row) {
            $path = "party_items.{$index}";

            if (! is_array($row)) {
                throw new InvalidValueObject($path.'.name', 'Informe o nome do item.');
            }

            $name = is_string($row['name'] ?? null) ? trim((string) preg_replace('/\s+/u', ' ', $row['name'])) : '';
            if ($name === '' || mb_strlen($name) > self::MAX_NAME) {
                throw new InvalidValueObject($path.'.name', 'Informe o nome do item (até 60 caracteres).');
            }

            $folded = self::fold($name);
            if (isset($names[$folded])) {
                throw new InvalidValueObject($path.'.name', 'Há itens com o mesmo nome.');
            }
            $names[$folded] = true;

            $category = is_string($row['category'] ?? null) ? PartyItemCategory::tryFrom($row['category']) : null;
            if ($category === null) {
                throw new InvalidValueObject($path.'.category', 'Escolha a categoria do item.');
            }

            $quantity = $row['quantity'] ?? null;
            if (! is_int($quantity) || $quantity < 0 || $quantity > self::MAX_QUANTITY) {
                throw new InvalidValueObject($path.'.quantity', 'Informe a quantidade (de 0 a 99.999).');
            }

            $id = $row['id'] ?? null;
            if ($id !== null && (! is_int($id) || $id < 1)) {
                throw new InvalidValueObject($path.'.name', 'Item inválido. Recarregue a página.');
            }

            $items[] = ['id' => $id, 'name' => $name, 'category' => $category, 'quantity' => $quantity];
        }

        return new self($items);
    }

    public function isEmpty(): bool
    {
        return $this->items === [];
    }

    /** Minúsculas e sem acento: "Refrigerante" e "refrigerante" são o mesmo item. */
    public static function fold(string $name): string
    {
        return TextNormalizer::normalize($name);
    }
}
