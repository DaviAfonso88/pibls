<?php

declare(strict_types=1);

use App\Modules\Access\Authorization\PermissionKey;
use Illuminate\Support\Facades\DB;

/*
| As chaves `estoque.*` e o papel ALMOXARIFADO entram por migration, como no ADR-028 (ADR-029; T008, T012).
*/

function inventoryPermissionsMigration(): object
{
    return require database_path('migrations/2026_12_01_100000_add_inventory_permissions_and_role.php');
}

/** @return list<string> `papel:chave`, em ordem */
function templatesOutsideInventory(): array
{
    return DB::table('role_templates')->where('role_code', '!=', 'ALMOXARIFADO')
        ->orderBy('role_code')->orderBy('permission_key')->get()
        ->map(fn (object $row) => "{$row->role_code}:{$row->permission_key}")->values()->all();
}

it('acrescenta as duas chaves do estoque e o papel ALMOXARIFADO com as duas', function () {
    $permissions = DB::table('permissions')->where('key', 'like', 'estoque.%')->orderBy('key')->get()
        ->map(fn (object $row) => [$row->key, $row->description, (bool) $row->is_own_scope])->all();

    expect($permissions)->toBe([
        ['estoque.read', 'Consultar o estoque do almoxarifado (lista, itens, histórico, movimentações e exportação)', false],
        ['estoque.write', 'Gerenciar o estoque do almoxarifado (cadastrar, editar, desativar, reativar e movimentar)', false],
    ])->and(DB::table('role_templates')->where('role_code', 'ALMOXARIFADO')->pluck('permission_key')->sort()->values()->all())
        ->toBe(['estoque.read', 'estoque.write'])
        ->and(DB::table('role_templates')->where('permission_key', 'like', 'estoque.%')->count())->toBe(2);
});

it('é idempotente: rodar o up duas vezes não duplica', function () {
    $migration = inventoryPermissionsMigration();

    $migration->down();
    $migration->up();
    $migration->up();

    expect(DB::table('permissions')->where('key', 'like', 'estoque.%')->count())->toBe(2)
        ->and(DB::table('role_templates')->where('role_code', 'ALMOXARIFADO')->count())->toBe(2);
});

it('o down remove só o que a migration acrescentou e deixa os 7 papéis antigos como estavam', function () {
    $others = templatesOutsideInventory();
    $keys = DB::table('permissions')->where('key', 'not like', 'estoque.%')->orderBy('key')->pluck('key')->all();

    inventoryPermissionsMigration()->down();

    expect(DB::table('permissions')->orderBy('key')->pluck('key')->all())->toBe($keys)
        ->and(DB::table('role_templates')->where('role_code', 'ALMOXARIFADO')->count())->toBe(0)
        ->and(templatesOutsideInventory())->toBe($others)
        ->and($keys)->toHaveCount(14)
        ->and(array_unique(array_map(fn (string $row) => strstr($row, ':', true), $others)))->toHaveCount(7);
});

it('o enum PermissionKey bate com a tabela permissions, com as 16 chaves', function () {
    $enum = array_map(fn (PermissionKey $key) => $key->value, PermissionKey::cases());

    expect($enum)->toHaveCount(16)
        ->toEqualCanonicalizing(DB::table('permissions')->pluck('key')->all());
});
