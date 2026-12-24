<?php

declare(strict_types=1);

use App\Modules\Events\Models\Event;
use App\Modules\Events\Models\EventRegistration;
use App\Modules\Events\Models\PartyItem;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

use function Pest\Laravel\deleteJson;
use function Pest\Laravel\getJson;
use function Pest\Laravel\postJson;

/*
| Inscrição numa confraternização (ADR-031): POST /api/public/events/{slug}/register com o objeto `party`. BR-103 (a
| escolha), BR-104 (estoque, Pix e vagas de pessoas sob a trava do evento), BR-105 (acompanhantes) e BR-110 (família).
*/

beforeEach(function () {
    config(['features.events' => true, 'queue.default' => 'database']);
    Carbon::setTestNow('2026-11-10 12:00:00');
});

afterEach(fn () => Carbon::setTestNow());

/**
 * Uma confraternização publicada com três itens: 10 refrigerantes, 2 kg de carne e 5 pacotes de carvão.
 *
 * @param  array<string, mixed>  $config
 * @return array{0: Event, 1: array<string, PartyItem>}
 */
function partyEvent(array $config = []): array
{
    $event = Event::factory()->published()->party($config)->create([
        'slug' => 'festa-de-fim-de-ano',
        'title' => 'Festa de fim de ano',
        'starts_at' => '2026-12-12 22:00:00',
        'location' => 'Salão social',
    ]);

    $items = [];
    foreach ([['Refrigerante 2 L', 'BEBIDA', 10], ['Carne (1 kg)', 'COMIDA', 2], ['Carvão', 'OUTROS', 5]] as $position => [$name, $category, $quantity]) {
        $items[$name] = $event->partyItems()->create(['name' => $name, 'category' => $category, 'quantity' => $quantity, 'position' => $position]);
    }

    return [$event, $items];
}

/**
 * @param  array<string, mixed>  $party
 * @param  array<string, mixed>  $overrides
 * @return array<string, mixed>
 */
function partyBody(array $party = [], array $overrides = []): array
{
    return [
        'participant_name' => 'Ana Souza',
        'phone' => '(31) 99999-8888',
        'consent' => true,
        'party' => [
            'age_band' => 'JOVEM',
            'participant_type' => 'MEMBRO',
            'observation' => 'NORMAL',
            'contribution' => 'PIX',
            ...$party,
        ],
        ...$overrides,
    ];
}

it('a página pública da confraternização traz as regras e o que resta de cada item, sem quem escolheu', function () {
    [, $items] = partyEvent(['max_people' => 50, 'max_companions' => 3]);

    $party = getJson('/api/public/events/festa-de-fim-de-ano')->assertOk()
        ->assertJsonPath('data.form_model', 'FESTA')
        ->json('data.party');

    expect($party)->toMatchArray([
        'accepts_pix' => true,
        'pix_amount_cents' => 4000,
        'pix_slots' => 10,
        'pix_slots_left' => 10,
        'accepts_no_contribution' => true,
        'age_bands' => ['CRIANCA', 'ADOLESCENTE', 'JOVEM', 'ADULTO'],
        'asks_age_band' => true,
        'max_companions' => 3,
        'accepts_family' => false,
        'people_left' => 50,
    ])->and($party['items'][0])->toBe(['id' => $items['Refrigerante 2 L']->id, 'name' => 'Refrigerante 2 L', 'category' => 'BEBIDA', 'remaining' => 10]);
});

it('evento do modelo padrão continua sem o bloco da confraternização', function () {
    Event::factory()->published()->create(['slug' => 'culto', 'starts_at' => '2026-12-05 12:00:00']);

    getJson('/api/public/events/culto')->assertOk()
        ->assertJsonPath('data.form_model', 'PADRAO')
        ->assertJsonPath('data.party', null);
});

it('inscreve levando itens e Pix: grava as escolhas, as respostas legíveis e devolve o resumo', function () {
    [$event, $items] = partyEvent();

    $response = postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody([
        'contribution' => 'AMBOS',
        'items' => [
            ['item_id' => $items['Carvão']->id, 'quantity' => 1],
            ['item_id' => $items['Refrigerante 2 L']->id, 'quantity' => 2],
        ],
        'participant_type' => 'CONVIDADO',
        'invited_by' => 'Pedro Lima',
    ]))->assertCreated();

    $registration = EventRegistration::query()->sole();

    $response->assertJsonPath('data.party', [
        'items' => [['name' => 'Refrigerante 2 L', 'quantity' => 2], ['name' => 'Carvão', 'quantity' => 1]],
        'pix_cents' => 4000,
        'companions' => [],
        'family_size' => null,
    ]);
    expect($registration->party_people)->toBe(1)
        ->and($registration->party_pix_cents)->toBe(4000)
        ->and($registration->answers)->toBe([
            ['key' => 'familia', 'label' => 'Pessoas da família', 'type' => 'TEXT', 'value' => null],
            ['key' => 'faixa_etaria', 'label' => 'Faixa etária', 'type' => 'TEXT', 'value' => 'Jovem'],
            ['key' => 'participante', 'label' => 'Participante', 'type' => 'TEXT', 'value' => 'Convidado de Pedro Lima'],
            ['key' => 'contribuicao', 'label' => 'Contribuição', 'type' => 'TEXT', 'value' => 'Itens: 2× Refrigerante 2 L, Carvão + Pix R$ 40,00'],
            ['key' => 'acompanhantes', 'label' => 'Acompanhantes', 'type' => 'TEXT', 'value' => null],
        ])
        ->and(DB::table('event_registration_items')->where('registration_id', $registration->id)->pluck('quantity', 'item_id')->all())
        ->toEqual([$items['Refrigerante 2 L']->id => 2, $items['Carvão']->id => 1]);

    // O estoque público já desconta
    getJson("/api/public/events/{$event->slug}")->assertJsonPath('data.party.items.0.remaining', 8)
        ->assertJsonPath('data.party.pix_slots_left', 9);
});

it('BR-105 acompanhantes contam como pessoas e, com o Pix por pessoa, multiplicam o valor', function () {
    partyEvent(['max_companions' => 2, 'pix_per_person' => true]);

    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody([
        'companions' => [['name' => 'Bia Souza', 'age_band' => 'CRIANCA'], ['name' => 'Caio Souza', 'age_band' => 'ADULTO']],
    ]))->assertCreated()->assertJsonPath('data.party.pix_cents', 12000)
        ->assertJsonPath('data.party.companions', ['Bia Souza', 'Caio Souza']);

    $registration = EventRegistration::query()->sole();
    expect($registration->party_people)->toBe(3)
        ->and($registration->answers[4]['value'])->toBe('Bia Souza (Criança), Caio Souza (Adulto)');
});

it('BR-105 recusa acompanhante a mais, sem nome ou repetido', function (array $companions, string $field, string $message) {
    partyEvent(['max_companions' => 2]);

    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody(['companions' => $companions]))
        ->assertUnprocessable()->assertFieldError($field, $message);

    expect(EventRegistration::query()->count())->toBe(0);
})->with([
    'três, com limite de dois' => [[['name' => 'Bia', 'age_band' => 'JOVEM'], ['name' => 'Caio', 'age_band' => 'JOVEM'], ['name' => 'Davi', 'age_band' => 'JOVEM']], 'party.companions', 'No máximo 2 acompanhante(s).'],
    'sem nome' => [[['name' => ' ', 'age_band' => 'JOVEM']], 'party.companions.0.name', 'Informe o nome do acompanhante.'],
    'mesmo nome' => [[['name' => 'Bia Souza', 'age_band' => 'JOVEM'], ['name' => 'bia  souza', 'age_band' => 'ADULTO']], 'party.companions', 'Há acompanhantes com o mesmo nome. Use o nome completo.'],
    'faixa que o evento não aceita' => [[['name' => 'Bia', 'age_band' => 'IDOSO']], 'party.companions.0.age_band', 'Selecione a faixa etária.'],
]);

it('BR-105 evento sem acompanhantes recusa qualquer um', function () {
    partyEvent();

    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody(['companions' => [['name' => 'Bia', 'age_band' => 'JOVEM']]]))
        ->assertUnprocessable()->assertFieldError('party.companions', 'Este evento não aceita acompanhantes.');
});

it('BR-110 a inscrição por família conta todas as pessoas, multiplica o Pix por pessoa e aparece na lista e no CSV', function () {
    [$event] = partyEvent(['accepts_family' => true, 'max_companions' => 2, 'max_people' => 10, 'pix_per_person' => true]);

    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody([
        'family_size' => 5,
        // Na família vale só a quantidade: o acompanhante com nome é descartado
        'companions' => [['name' => 'Bia Souza', 'age_band' => 'JOVEM']],
    ]))->assertCreated()
        ->assertJsonPath('data.party.family_size', 5)
        ->assertJsonPath('data.party.companions', [])
        ->assertJsonPath('data.party.pix_cents', 20000);

    expect(EventRegistration::query()->sole()->party_people)->toBe(5);
    getJson('/api/public/events/festa-de-fim-de-ano')->assertJsonPath('data.party.people_left', 5);

    asStaff('COMUNICACAO');
    getJson("/api/admin/events/{$event->id}/registrations")->assertOk()
        ->assertJsonPath('data.0.participant_name', 'Ana Souza')
        ->assertJsonPath('data.0.answers.0', ['key' => 'familia', 'label' => 'Pessoas da família', 'type' => 'TEXT', 'value' => '5']);
    expect($this->get("/api/admin/events/{$event->id}/registrations/export.csv")->assertOk()->streamedContent())
        ->toContain(';5;Jovem;Membro;');
});

it('BR-110 recusa família fora do tamanho ou em evento que não a aceita', function (bool $accepts, mixed $size, string $message) {
    partyEvent(['accepts_family' => $accepts]);

    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody(['family_size' => $size]))
        ->assertUnprocessable()->assertFieldError('party.family_size', $message);

    expect(EventRegistration::query()->count())->toBe(0);
})->with([
    'uma pessoa só' => [true, 1, 'Informe quantas pessoas da família vão, contando com você (de 2 a 30).'],
    'gente demais' => [true, 31, 'Informe quantas pessoas da família vão, contando com você (de 2 a 30).'],
    'texto' => [true, 'cinco', 'Informe quantas pessoas da família vão, contando com você (de 2 a 30).'],
    'evento sem família' => [false, 4, 'Este evento não aceita inscrição por família.'],
]);

it('BR-104 a família maior que as vagas de pessoas é recusada', function () {
    partyEvent(['accepts_family' => true, 'max_people' => 4]);

    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody(['family_size' => 5]))
        ->assertConflict()->assertJsonPath('error.message', 'Não há mais o suficiente de: Vagas do evento.');
    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody(['family_size' => 4]))->assertCreated();
});

it('BR-103 o evento que não pede a faixa etária inscreve sem ela, também nos acompanhantes', function () {
    partyEvent(['asks_age_band' => false, 'max_companions' => 1]);

    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody([
        'age_band' => null,
        'companions' => [['name' => 'Bia Souza']],
    ]))->assertCreated();

    $answers = collect(EventRegistration::query()->sole()->answers)->pluck('value', 'key');
    expect($answers['faixa_etaria'])->toBeNull()->and($answers['acompanhantes'])->toBe('Bia Souza');
});

it('BR-103 valida a escolha contra as regras do evento', function (array $config, array $party, string $field, string $message) {
    partyEvent($config);

    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody($party))
        ->assertUnprocessable()->assertFieldError($field, $message);

    expect(EventRegistration::query()->count())->toBe(0);
})->with([
    'sem faixa etária' => [[], ['age_band' => null], 'party.age_band', 'Selecione a faixa etária.'],
    'faixa não aceita' => [['age_bands' => ['ADULTO']], ['age_band' => 'JOVEM'], 'party.age_band', 'Selecione a faixa etária.'],
    'sem membro ou convidado' => [[], ['participant_type' => 'VISITA'], 'party.participant_type', 'Selecione se é membro ou convidado.'],
    'convidado sem quem convidou' => [[], ['participant_type' => 'CONVIDADO', 'invited_by' => ' '], 'party.invited_by', 'Informe quem convidou.'],
    'sem tipo de contribuição' => [[], ['contribution' => null], 'party.contribution', 'Selecione o tipo de contribuição.'],
    'Pix com o Pix desligado' => [['accepts_pix' => false], ['contribution' => 'PIX'], 'party.contribution', 'Este evento não recebe contribuição com Pix.'],
    '"não consigo" desligado' => [['accepts_no_contribution' => false], ['observation' => 'NAO_CONSIGO'], 'party.observation', 'Este evento pede uma contribuição para a inscrição.'],
    'itens sem nenhum item' => [[], ['contribution' => 'ITENS', 'items' => []], 'party.items', 'Selecione pelo menos 1 item.'],
    'item de outro evento' => [[], ['contribution' => 'ITENS', 'items' => [['item_id' => 999999, 'quantity' => 1]]], 'party.items', 'Item desconhecido. Recarregue a página.'],
    'quantidade zero' => [[], ['contribution' => 'ITENS', 'items' => [['item_id' => 0, 'quantity' => 0]]], 'party.items', 'Item desconhecido. Recarregue a página.'],
]);

it('BR-103 aceita "não consigo contribuir agora" quando o evento permite, sem tocar no estoque', function () {
    partyEvent();

    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody(['observation' => 'NAO_CONSIGO', 'contribution' => 'AMBOS']))
        ->assertCreated()->assertJsonPath('data.party', ['items' => [], 'pix_cents' => null, 'companions' => [], 'family_size' => null]);

    $registration = EventRegistration::query()->sole();
    expect($registration->party_pix_cents)->toBeNull()
        ->and($registration->answers[3]['value'])->toBe('Não consegue contribuir')
        ->and(DB::table('event_registration_items')->count())->toBe(0);
});

it('BR-104 recusa item sem unidades suficientes, diz qual faltou e não grava nada', function () {
    [, $items] = partyEvent();

    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody([
        'contribution' => 'ITENS',
        'items' => [['item_id' => $items['Carne (1 kg)']->id, 'quantity' => 3], ['item_id' => $items['Carvão']->id, 'quantity' => 1]],
    ]))->assertConflict()
        ->assertJsonPath('error.code', 'PARTY_SHORTAGE')
        ->assertJsonPath('error.message', 'Não há mais o suficiente de: Carne (1 kg).')
        ->assertJsonPath('error.details.0.code', "item:{$items['Carne (1 kg)']->id}");

    expect(EventRegistration::query()->count())->toBe(0)->and(DB::table('event_registration_items')->count())->toBe(0);
});

it('BR-104 as vagas por Pix e as de pessoas acabam', function () {
    partyEvent(['pix_slots' => 1, 'max_people' => 2, 'max_companions' => 2]);

    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody())->assertCreated();

    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody([], ['participant_name' => 'Bruno Lima']))
        ->assertConflict()->assertJsonPath('error.message', 'Não há mais o suficiente de: Contribuição por Pix.');

    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody([
        'observation' => 'NAO_CONSIGO',
        'companions' => [['name' => 'Bia Lima', 'age_band' => 'JOVEM']],
    ], ['participant_name' => 'Bruno Lima']))
        ->assertConflict()->assertJsonPath('error.message', 'Não há mais o suficiente de: Vagas do evento.');

    getJson('/api/public/events/festa-de-fim-de-ano')->assertJsonPath('data.party.people_left', 1)
        ->assertJsonPath('data.party.pix_slots_left', 0);
});

it('BR-104 cancelar a inscrição pelo painel devolve os itens e a vaga do Pix', function () {
    [$event, $items] = partyEvent();
    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody([
        'contribution' => 'AMBOS',
        'items' => [['item_id' => $items['Carne (1 kg)']->id, 'quantity' => 2]],
    ]))->assertCreated();

    getJson('/api/public/events/festa-de-fim-de-ano')->assertJsonPath('data.party.items.1.remaining', 0);

    asStaff('COMUNICACAO');
    $registration = EventRegistration::query()->sole();
    deleteJson("/api/admin/events/{$event->id}/registrations/{$registration->id}", ['reason' => 'CANCELLED'])->assertNoContent();

    getJson('/api/public/events/festa-de-fim-de-ano')->assertJsonPath('data.party.items.1.remaining', 2)
        ->assertJsonPath('data.party.pix_slots_left', 10);
});

it('BR-022 a confraternização sempre pede o nome e o telefone e barra a duplicada', function () {
    partyEvent();

    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody([], ['phone' => null]))
        ->assertUnprocessable()->assertJsonPath('error.details.0.field', 'phone');

    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody())->assertCreated();
    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody(['observation' => 'NAO_CONSIGO']))
        ->assertConflict()->assertJsonPath('error.code', 'DUPLICATE_REGISTRATION');

    // A duplicada não consumiu a vaga do Pix
    getJson('/api/public/events/festa-de-fim-de-ano')->assertJsonPath('data.party.pix_slots_left', 9);
});

it('a lista e o CSV de inscritos mostram as colunas da confraternização', function () {
    [$event, $items] = partyEvent();
    postJson('/api/public/events/festa-de-fim-de-ano/register', partyBody([
        'contribution' => 'ITENS',
        'items' => [['item_id' => $items['Carvão']->id, 'quantity' => 3]],
    ]))->assertCreated();

    asStaff('COMUNICACAO');
    getJson("/api/admin/events/{$event->id}/registrations")->assertOk()
        ->assertJsonPath('data.0.answers.3.value', 'Itens: 3× Carvão');

    $csv = $this->get("/api/admin/events/{$event->id}/registrations/export.csv")->assertOk()->streamedContent();
    expect($csv)->toContain('Quem fez a inscrição')
        ->and($csv)->toContain('Pessoas da família;Faixa etária;Participante;Contribuição;Acompanhantes')
        ->and($csv)->toContain('Jovem;Membro;Itens: 3× Carvão;');
});
