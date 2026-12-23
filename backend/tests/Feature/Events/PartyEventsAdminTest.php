<?php

declare(strict_types=1);

use App\Modules\Events\Models\Event;
use App\Modules\Events\Models\EventRegistration;
use App\Modules\Events\Models\PartyItem;
use App\Modules\Ministries\Models\MinistryGroup;
use App\Modules\Platform\Models\AuditLog;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

use function Pest\Laravel\getJson;
use function Pest\Laravel\patchJson;
use function Pest\Laravel\postJson;

/*
| Confraternização no painel (ADR-031): cadastro e edição com `form_model = FESTA`, as regras (`party_config`) e os itens
| (`party_items`). BR-107 (item escolhido não sai), BR-108 (item ou Pix) e BR-109 (modelo trava com inscrições).
*/

beforeEach(function () {
    config(['features.events' => true]);
    Carbon::setTestNow('2026-11-10 12:00:00');
});

afterEach(fn () => Carbon::setTestNow());

/** @return array<string, mixed> */
function partyEventInput(array $overrides = []): array
{
    return [
        'title' => 'Festa de fim de ano',
        'slug' => 'festa-de-fim-de-ano',
        'ministry_id' => MinistryGroup::factory()->create()->getKey(),
        'description' => '<p>Confraternização da igreja.</p>',
        'starts_at' => '2026-12-12T19:00:00-03:00',
        'location' => 'Salão social',
        'form_model' => 'FESTA',
        'party_config' => [
            'accepts_pix' => true,
            'pix_amount_cents' => 3000,
            'pix_slots' => 20,
            'pix_per_person' => false,
            'accepts_no_contribution' => false,
            'age_bands' => ['JOVEM', 'ADULTO'],
            'max_people' => 80,
            'max_companions' => 3,
        ],
        'party_items' => [
            ['name' => 'Refrigerante 2 L', 'category' => 'BEBIDA', 'quantity' => 12],
            ['name' => 'Carne (1 kg)', 'category' => 'COMIDA', 'quantity' => 6],
        ],
        ...$overrides,
    ];
}

it('cadastra a confraternização com as regras e os itens, sempre pedindo nome e telefone e sem perguntas', function () {
    asStaff('COMUNICACAO');

    $response = postJson('/api/admin/events', partyEventInput([
        'asks_participant_name' => false,
        'asks_phone' => false,
        'form_schema' => [['key' => 'camiseta', 'label' => 'Camiseta', 'type' => 'TEXT', 'required' => false]],
    ]))->assertCreated();

    $event = Event::query()->sole();
    $response->assertJsonPath('data.form_model', 'FESTA')
        ->assertJsonPath('data.party_config.pix_amount_cents', 3000)
        ->assertJsonPath('data.party_config.age_bands', ['JOVEM', 'ADULTO'])
        ->assertJsonPath('data.party_items.0.name', 'Refrigerante 2 L')
        ->assertJsonPath('data.party_items.1.used', 0)
        ->assertJsonPath('data.form_schema', []);
    expect($event->asks_participant_name)->toBeTrue()
        ->and($event->asks_phone)->toBeTrue()
        ->and($event->partyItems()->pluck('quantity', 'name')->all())->toBe(['Refrigerante 2 L' => 12, 'Carne (1 kg)' => 6]);
});

it('guarda se pede a faixa etária e se aceita família; sem os campos, pede a faixa e não aceita família', function () {
    asStaff('COMUNICACAO');

    postJson('/api/admin/events', partyEventInput())->assertCreated()
        ->assertJsonPath('data.party_config.asks_age_band', true)
        ->assertJsonPath('data.party_config.accepts_family', false);

    // Sem pedir a faixa, a lista vazia não é erro e volta completa
    postJson('/api/admin/events', partyEventInput([
        'slug' => 'festa-das-familias',
        'party_config' => ['accepts_pix' => false, 'asks_age_band' => false, 'age_bands' => [], 'accepts_family' => true],
    ]))->assertCreated()
        ->assertJsonPath('data.party_config.asks_age_band', false)
        ->assertJsonPath('data.party_config.accepts_family', true)
        ->assertJsonPath('data.party_config.age_bands', ['CRIANCA', 'ADOLESCENTE', 'JOVEM', 'ADULTO']);
});

it('BR-108 recusa a confraternização sem item e sem Pix', function () {
    asStaff('COMUNICACAO');

    postJson('/api/admin/events', partyEventInput([
        'party_config' => ['accepts_pix' => false],
        'party_items' => [],
    ]))->assertUnprocessable()->assertFieldError('party_items', 'Cadastre ao menos um item ou mostre a opção de contribuir com Pix.');

    expect(Event::query()->count())->toBe(0);
});

it('valida as regras e os itens, com o erro no campo certo', function (array $override, string $field) {
    asStaff('COMUNICACAO');

    postJson('/api/admin/events', partyEventInput($override))->assertUnprocessable()->assertFieldErrors([$field]);
})->with([
    'Pix sem valor' => [['party_config' => ['accepts_pix' => true, 'pix_amount_cents' => 0, 'pix_slots' => 5]], 'party_config.pix_amount_cents'],
    'Pix sem vagas' => [['party_config' => ['accepts_pix' => true, 'pix_amount_cents' => 1000, 'pix_slots' => 0]], 'party_config.pix_slots'],
    'acompanhantes demais' => [['party_config' => ['accepts_pix' => false, 'max_companions' => 11]], 'party_config.max_companions'],
    'sem faixa etária' => [['party_config' => ['accepts_pix' => false, 'age_bands' => []]], 'party_config.age_bands'],
    'item sem nome' => [['party_items' => [['name' => ' ', 'category' => 'BEBIDA', 'quantity' => 1]]], 'party_items.0.name'],
    'itens com o mesmo nome' => [['party_items' => [['name' => 'Gelo', 'category' => 'OUTROS', 'quantity' => 1], ['name' => 'gelo', 'category' => 'OUTROS', 'quantity' => 2]]], 'party_items.1.name'],
    'categoria que não existe' => [['party_items' => [['name' => 'Gelo', 'category' => 'GELADOS', 'quantity' => 1]]], 'party_items.0.category'],
    'quantidade negativa' => [['party_items' => [['name' => 'Gelo', 'category' => 'OUTROS', 'quantity' => -1]]], 'party_items.0.quantity'],
]);

it('edita os itens: renomeia, muda a quantidade, acrescenta e remove o que ninguém escolheu', function () {
    asStaff('COMUNICACAO');
    $id = postJson('/api/admin/events', partyEventInput())->assertCreated()->json('data.id');
    $event = Event::query()->findOrFail($id);
    [$soda, $meat] = $event->partyItems()->get()->all();

    patchJson("/api/admin/events/{$id}", [
        'party_config' => partyEventInput()['party_config'],
        'party_items' => [
            ['id' => $meat->id, 'name' => 'Carne bovina (1 kg)', 'category' => 'COMIDA', 'quantity' => 8],
            ['name' => 'Carvão', 'category' => 'OUTROS', 'quantity' => 4],
        ],
    ])->assertOk()->assertJsonPath('data.party_items.0.name', 'Carne bovina (1 kg)');

    expect($event->partyItems()->get()->map(fn (PartyItem $i) => [$i->name, $i->quantity])->all())
        ->toBe([['Carne bovina (1 kg)', 8], ['Carvão', 4]])
        ->and(PartyItem::query()->find($soda->id))->toBeNull()
        ->and(AuditLog::query()->where('action', 'event.updated')->latest('id')->firstOrFail()->changes['fields'])->toContain('party_items');
});

it('troca os nomes de dois itens entre si sem esbarrar na constraint única', function () {
    asStaff('COMUNICACAO');
    $id = postJson('/api/admin/events', partyEventInput())->assertCreated()->json('data.id');
    [$soda, $meat] = Event::query()->findOrFail($id)->partyItems()->get()->all();

    patchJson("/api/admin/events/{$id}", ['party_items' => [
        ['id' => $soda->id, 'name' => 'Carne (1 kg)', 'category' => 'COMIDA', 'quantity' => 6],
        ['id' => $meat->id, 'name' => 'Refrigerante 2 L', 'category' => 'BEBIDA', 'quantity' => 12],
    ], 'party_config' => partyEventInput()['party_config']])->assertOk();

    expect(PartyItem::query()->findOrFail($soda->id)->name)->toBe('Carne (1 kg)');
});

it('BR-107 o item já escolhido não sai da lista', function () {
    asStaff('COMUNICACAO');
    $id = postJson('/api/admin/events', partyEventInput())->assertCreated()->json('data.id');
    $event = Event::query()->findOrFail($id);
    [$soda, $meat] = $event->partyItems()->get()->all();
    $registration = EventRegistration::factory()->create(['event_id' => $id]);
    DB::table('event_registration_items')->insert(['registration_id' => $registration->id, 'item_id' => $soda->id, 'quantity' => 2]);

    patchJson("/api/admin/events/{$id}", [
        'party_config' => partyEventInput()['party_config'],
        'party_items' => [['id' => $meat->id, 'name' => 'Carne (1 kg)', 'category' => 'COMIDA', 'quantity' => 6]],
    ])->assertConflict()
        ->assertJsonPath('error.code', 'PARTY_ITEM_IN_USE')
        ->assertJsonPath('error.message', 'Já há inscrições com Refrigerante 2 L. Esses itens não podem sair da lista; para não receber mais, retire as unidades livres no estoque.');

    expect($event->partyItems()->count())->toBe(2);

    // Reduzir abaixo do que já foi escolhido é permitido: o estoque mostra o excedente
    patchJson("/api/admin/events/{$id}", [
        'party_config' => partyEventInput()['party_config'],
        'party_items' => [
            ['id' => $soda->id, 'name' => 'Refrigerante 2 L', 'category' => 'BEBIDA', 'quantity' => 1],
            ['id' => $meat->id, 'name' => 'Carne (1 kg)', 'category' => 'COMIDA', 'quantity' => 6],
        ],
    ])->assertOk()->assertJsonPath('data.party_items.0.used', 2);
});

it('BR-109 o modelo do formulário não muda depois da primeira inscrição', function () {
    asStaff('COMUNICACAO');
    $id = postJson('/api/admin/events', partyEventInput())->assertCreated()->json('data.id');

    // Sem inscrições: vira padrão e perde regras e itens
    patchJson("/api/admin/events/{$id}", ['form_model' => 'PADRAO'])->assertOk()
        ->assertJsonPath('data.form_model', 'PADRAO')->assertJsonPath('data.party_config', null);
    expect(PartyItem::query()->count())->toBe(0);

    // E volta a ser confraternização, com as regras padrão
    patchJson("/api/admin/events/{$id}", ['form_model' => 'FESTA'])->assertOk()
        ->assertJsonPath('data.party_config.pix_amount_cents', 4000);

    EventRegistration::factory()->create(['event_id' => $id]);
    patchJson("/api/admin/events/{$id}", ['form_model' => 'PADRAO'])->assertConflict()
        ->assertJsonPath('error.code', 'FORM_MODEL_LOCKED')
        ->assertJsonPath('error.message', 'Este evento já tem inscrições; o modelo do formulário não pode mudar.');
});

it('o evento padrão ignora regras e itens de confraternização mandados por engano', function () {
    asStaff('COMUNICACAO');

    postJson('/api/admin/events', partyEventInput(['form_model' => 'PADRAO']))->assertCreated()
        ->assertJsonPath('data.form_model', 'PADRAO')
        ->assertJsonPath('data.party_items', null);

    expect(PartyItem::query()->count())->toBe(0);
});

it('quem só lê inscritos vê o evento com os itens, mas não altera', function () {
    asStaff('COMUNICACAO');
    $id = postJson('/api/admin/events', partyEventInput())->assertCreated()->json('data.id');

    asStaff('SECRETARIA');
    getJson("/api/admin/events/{$id}")->assertOk()->assertJsonPath('data.party_items.0.quantity', 12);
    patchJson("/api/admin/events/{$id}", ['party_items' => []])->assertForbidden();
});
