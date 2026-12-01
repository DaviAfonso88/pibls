<?php

declare(strict_types=1);

use App\Modules\Inventory\Models\InventoryItem;
use Illuminate\Support\Facades\Gate;

/*
| Quem pode ver e mexer no estoque (CAP-21, FR-001; T019): consultar é `estoque.read` ou `estoque.write`; gerenciar é só
| `estoque.write`.
*/

it('autoriza pela permissão, não pelo papel', function (array $permissions, bool $canView, bool $canManage) {
    $gate = Gate::forUser(userWithPermissions($permissions));
    $item = InventoryItem::factory()->create();

    expect($gate->allows('viewAny', InventoryItem::class))->toBe($canView)
        ->and($gate->allows('view', $item))->toBe($canView)
        ->and($gate->allows('manage', InventoryItem::class))->toBe($canManage);
})->with([
    'só consulta' => [['estoque.read'], true, false],
    'só gerência' => [['estoque.write'], true, true],
    'as duas' => [['estoque.read', 'estoque.write'], true, true],
    'outra área' => [['leads.read', 'settings.write'], false, false],
    'nenhuma' => [[], false, false],
]);

it('entre os papéis de referência, só o ALMOXARIFADO acessa o estoque', function (string $role) {
    $gate = Gate::forUser(userWithRole($role));
    $expected = $role === 'ALMOXARIFADO';

    expect($gate->allows('viewAny', InventoryItem::class))->toBe($expected)
        ->and($gate->allows('manage', InventoryItem::class))->toBe($expected);
})->with(ROLE_CODES);

it('recusa com a mensagem de acesso negado do painel', function () {
    $response = Gate::forUser(userWithRole('PASTORAL'))->inspect('viewAny', InventoryItem::class);

    expect($response->denied())->toBeTrue()
        ->and($response->message())->toBe(__('errors.forbidden'));
});
