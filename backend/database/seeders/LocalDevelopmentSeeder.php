<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Modules\Access\Models\User;
use App\Modules\Content\Models\Bulletin;
use App\Modules\Content\Models\PalavraVivaPost;
use App\Modules\Events\Models\Event;
use App\Modules\Events\Models\EventRegistration;
use App\Modules\Inventory\Actions\CreateInventoryItem;
use App\Modules\Inventory\Actions\RecordMovement;
use App\Modules\Inventory\Enums\ConservationState;
use App\Modules\Inventory\Enums\InventoryCategory;
use App\Modules\Inventory\Enums\InventoryHistoryKind;
use App\Modules\Inventory\Enums\InventoryItemKind;
use App\Modules\Inventory\Enums\InventoryUnit;
use App\Modules\Inventory\Models\InventoryItem;
use App\Modules\Leads\Models\Lead;
use App\Modules\Leads\Models\LeadActivity;
use App\Modules\Ministries\Models\MinistryGroup;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Dados falsos e um usuário por papel de referência, só para desenvolvimento local e CI.
 * Usuários reais nunca entram por aqui: em produção são criados pelo phpMyAdmin (BR-077).
 */
class LocalDevelopmentSeeder extends Seeder
{
    /** @var array<string, array{email: string, name: string}> */
    private const ROLE_USERS = [
        'COMUNICACAO' => ['email' => 'comunicacao@pibls.test', 'name' => 'Teste Comunicação'],
        'SECRETARIA' => ['email' => 'secretaria@pibls.test', 'name' => 'Teste Secretaria'],
        'TESOURARIA' => ['email' => 'tesouraria@pibls.test', 'name' => 'Teste Tesouraria'],
        'ORACAO' => ['email' => 'oracao@pibls.test', 'name' => 'Teste Oração'],
        'PASTORAL' => ['email' => 'pastoral@pibls.test', 'name' => 'Teste Pastoral'],
        'LIDER_MINISTERIO' => ['email' => 'lider@pibls.test', 'name' => 'Teste Líder de Ministério'],
        'ADMIN_TECNICO' => ['email' => 'admin@pibls.test', 'name' => 'Teste Administrador Técnico'],
        'ALMOXARIFADO' => ['email' => 'almoxarifado@pibls.test', 'name' => 'Teste Almoxarifado'],
    ];

    /**
     * Usuário só dos testes de ponta a ponta da redefinição de senha: muda a senha duas vezes e a devolve ao valor
     * original, sem nunca tocar nos usuários de papel (que os outros testes usam). Fora do domínio `@pibls.test`.
     */
    private const PASSWORD_RESET_USER = [
        'email' => 'redefinicao@pibls.example',
        'name' => 'Teste Redefinição de Senha',
        'role' => 'ORACAO',
    ];

    /** Segunda pessoa do almoxarifado: o histórico precisa de dois autores (spec 002, US3). */
    private const SECOND_STOREKEEPER = [
        'email' => 'almoxarifado2@pibls.test',
        'name' => 'Teste Almoxarifado Dois',
        'role' => 'ALMOXARIFADO',
    ];

    /** Quem só consulta o estoque: uma permissão do papel, sem o papel inteiro (ADR-029; `role_code` é só rótulo). */
    private const INVENTORY_READER = [
        'email' => 'consulta-estoque@pibls.test',
        'name' => 'Teste Consulta do Estoque',
        'role' => 'TESTE',
        'permission' => 'estoque.read',
    ];

    /** Materiais de consumo: nome, categoria, unidade, local, quantidade e estoque mínimo. */
    private const CONSUMABLES = [
        ['Papel A4', InventoryCategory::Escritorio, InventoryUnit::Resma, 'Armário da secretaria', 12, 5],
        ['Caneta azul', InventoryCategory::Escritorio, InventoryUnit::Caixa, 'Armário da secretaria', 3, 2],
        ['Envelope pardo', InventoryCategory::Escritorio, InventoryUnit::Pacote, 'Armário da secretaria', 4, null],
        ['Copo plástico 200 ml', InventoryCategory::Descartaveis, InventoryUnit::Pacote, 'Despensa da cozinha', 8, 10],
        ['Guardanapo', InventoryCategory::Descartaveis, InventoryUnit::Pacote, 'Despensa da cozinha', 25, 10],
        ['Café em pó 500 g', InventoryCategory::CopaCozinha, InventoryUnit::Pacote, 'Despensa da cozinha', 6, 4],
        ['Detergente', InventoryCategory::LimpezaHigiene, InventoryUnit::Frasco, 'Depósito de limpeza', 2, 6],
        ['Água sanitária', InventoryCategory::LimpezaHigiene, InventoryUnit::Galao, 'Depósito de limpeza', 5, 2],
        ['Papel higiênico', InventoryCategory::LimpezaHigiene, InventoryUnit::Fardo, 'Depósito de limpeza', 0, 2],
    ];

    /** Patrimônio: nome, categoria, unidade, local, quantidade e estado de conservação. */
    private const ASSETS = [
        ['Cadeira plástica', InventoryCategory::Mobiliario, InventoryUnit::Unidade, 'Salão social', 120, ConservationState::Bom],
        ['Sofá de 3 lugares', InventoryCategory::Mobiliario, InventoryUnit::Unidade, 'Recepção', 2, ConservationState::Regular],
        ['Mesa dobrável', InventoryCategory::Mobiliario, InventoryUnit::Unidade, 'Salão social', 15, ConservationState::Bom],
        ['Vasilha grande com tampa', InventoryCategory::CopaCozinha, InventoryUnit::Unidade, 'Cozinha', 10, ConservationState::Bom],
        ['Caixa de som ativa', InventoryCategory::SomVideoEletronicos, InventoryUnit::Unidade, 'Sala de som', 4, ConservationState::Novo],
        ['Furadeira', InventoryCategory::FerramentasManutencao, InventoryUnit::Unidade, 'Depósito de limpeza', 1, ConservationState::Ruim],
    ];

    /** Movimentações de exemplo: item, tipo, quantidade (no ajuste, a contada) e observação. */
    private const MOVEMENTS = [
        ['Papel A4', InventoryHistoryKind::Entrada, 5, 'Compra na papelaria'],
        ['Papel A4', InventoryHistoryKind::Saida, 3, 'Secretaria'],
        ['Copo plástico 200 ml', InventoryHistoryKind::Saida, 2, 'Culto de domingo'],
        ['Guardanapo', InventoryHistoryKind::Saida, 5, 'Ministério Infantil'],
        ['Café em pó 500 g', InventoryHistoryKind::Ajuste, 5, 'Contagem do armário'],
    ];

    public function run(): void
    {
        if (app()->isProduction()) {
            throw new RuntimeException('O LocalDevelopmentSeeder grava dados falsos e não roda em produção.');
        }

        $password = config('pibls.test_users_password');
        if (! is_string($password) || $password === '') {
            throw new RuntimeException('Defina TEST_USERS_PASSWORD no .env para criar os usuários de teste.');
        }

        $ministry = MinistryGroup::query()->where('category', 'MINISTERIO')->orderBy('display_order')->firstOrFail();

        $accounts = [];
        foreach (self::ROLE_USERS as $roleCode => $attributes) {
            $accounts[] = [$roleCode, $attributes['email'], $attributes['name']];
        }
        foreach ([self::PASSWORD_RESET_USER, self::SECOND_STOREKEEPER] as $extra) {
            $accounts[] = [$extra['role'], $extra['email'], $extra['name']];
        }

        foreach ($accounts as [$roleCode, $email, $name]) {
            // Só o líder de ministério usa permissões `.own`, que exigem ministério vinculado (BR-075)
            $user = $this->account($email, $name, $password, $roleCode === 'LIDER_MINISTERIO' ? $ministry->getKey() : null);

            // Mesma instrução do runbook de provisionamento; a aplicação em si nunca grava aqui (BR-077)
            DB::statement(
                'INSERT IGNORE INTO user_permissions (user_id, role_code, permission_key)
                 SELECT ?, role_code, permission_key FROM role_templates WHERE role_code = ?',
                [$user->getKey(), $roleCode],
            );
        }

        $reader = $this->account(self::INVENTORY_READER['email'], self::INVENTORY_READER['name'], $password);
        DB::statement(
            'INSERT IGNORE INTO user_permissions (user_id, role_code, permission_key) VALUES (?, ?, ?)',
            [$reader->getKey(), self::INVENTORY_READER['role'], self::INVENTORY_READER['permission']],
        );

        $this->seedContent($ministry);
        $this->seedInventory();
    }

    /** Itens de exemplo do almoxarifado, criados como o painel os cria (com histórico e autoria, BR-091). */
    private function seedInventory(): void
    {
        if (InventoryItem::query()->exists()) {
            return; // já populado: rodar de novo não duplica
        }

        $actor = User::query()->where('email', self::ROLE_USERS['ALMOXARIFADO']['email'])->firstOrFail();
        $create = app(CreateInventoryItem::class);

        foreach (self::CONSUMABLES as [$name, $category, $unit, $location, $quantity, $minimum]) {
            $create([
                'name' => $name,
                'category' => $category,
                'kind' => InventoryItemKind::Consumo,
                'unit' => $unit,
                'location' => $location,
                'minimum_quantity' => $minimum,
                'conservation_state' => null,
                'notes' => null,
            ], $quantity, $actor);
        }

        foreach (self::ASSETS as [$name, $category, $unit, $location, $quantity, $state]) {
            $create([
                'name' => $name,
                'category' => $category,
                'kind' => InventoryItemKind::Patrimonio,
                'unit' => $unit,
                'location' => $location,
                'minimum_quantity' => null,
                'conservation_state' => $state,
                'notes' => null,
            ], $quantity, $actor);
        }

        $record = app(RecordMovement::class);

        foreach (self::MOVEMENTS as [$name, $kind, $amount, $note]) {
            $record(InventoryItem::query()->where('name', $name)->firstOrFail(), $kind, $amount, $note, $actor);
        }
    }

    /** O usuário de teste com este e-mail, criado se ainda não existir. */
    private function account(string $email, string $name, string $password, ?int $ministryId = null): User
    {
        return User::query()->where('email', $email)->first()
            ?? User::factory()->create([
                'email' => $email,
                'name' => $name,
                'password' => $password,
                'ministry_id' => $ministryId,
            ]);
    }

    private function seedContent(MinistryGroup $ministry): void
    {
        if (Bulletin::query()->exists() || Lead::query()->exists()) {
            return; // já populado: rodar de novo não duplica
        }

        MinistryGroup::factory()->cell()->count(3)->create();

        Bulletin::factory()->count(8)->create();
        Bulletin::factory()->scheduled()->create();

        PalavraVivaPost::factory()->count(5)->create();
        PalavraVivaPost::factory()->scheduled()->create();

        $actor = User::query()->where('email', self::ROLE_USERS['SECRETARIA']['email'])->firstOrFail();

        Lead::factory()->visitante()->count(2)->create();
        Lead::factory()->membro()->create();
        Lead::factory()->oracao()->count(2)->create();
        Lead::factory()->ministerio($ministry)->create();
        Lead::factory()->count(2)->create();
        // Contatos parados há mais de 3 dias aparecem em destaque na caixa (BR-010)
        Lead::factory()->waitingDays(5)->create();

        $inProgress = Lead::factory()->create([
            'status' => 'EM_ATENDIMENTO',
            'assigned_to' => $actor->getKey(),
        ]);
        LeadActivity::factory()->create([
            'lead_id' => $inProgress->getKey(),
            'actor_user_id' => $actor->getKey(),
            'from_status' => 'NOVO',
            'to_status' => 'EM_ATENDIMENTO',
            'assigned_to' => $actor->getKey(),
            'note' => 'Primeiro contato feito por telefone.',
        ]);

        $event = Event::factory()->published()->create(['ministry_id' => $ministry->getKey()]);
        EventRegistration::factory()->count(3)->create(['event_id' => $event->getKey()]);
        Event::factory()->create(['ministry_id' => $ministry->getKey()]);
    }
}
