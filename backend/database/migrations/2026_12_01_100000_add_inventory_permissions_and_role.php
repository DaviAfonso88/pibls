<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// ADR-029: as permissões do almoxarifado e o papel de referência ALMOXARIFADO, em bancos que já têm o seed.
// É migration (e não código da aplicação), por isso não fere a BR-077. Idempotente. Bancos novos recebem as mesmas
// linhas pelo seed (`database/data/initial_content.php`). Quem já existe não ganha nada em `user_permissions`.
return new class extends Migration
{
    private const PERMISSIONS = [
        'estoque.read' => 'Consultar o estoque do almoxarifado (lista, itens, histórico, movimentações e exportação)',
        'estoque.write' => 'Gerenciar o estoque do almoxarifado (cadastrar, editar, desativar, reativar e movimentar)',
    ];

    private const ROLE = 'ALMOXARIFADO';

    public function up(): void
    {
        $permissions = [];
        $templates = [];
        foreach (self::PERMISSIONS as $key => $description) {
            $permissions[] = ['key' => $key, 'description' => $description, 'is_own_scope' => false];
            $templates[] = ['role_code' => self::ROLE, 'permission_key' => $key];
        }

        DB::table('permissions')->insertOrIgnore($permissions);
        DB::table('role_templates')->insertOrIgnore($templates);
    }

    public function down(): void
    {
        // Primeiro o modelo do papel, que aponta para as chaves. Com usuários usando as chaves, a FK barra a volta.
        DB::table('role_templates')->whereIn('permission_key', array_keys(self::PERMISSIONS))->delete();
        DB::table('permissions')->whereIn('key', array_keys(self::PERMISSIONS))->delete();
    }
};
