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
use function Pest\Laravel\postJson;

/*
| Estoque da confraternização (ADR-031): GET /api/admin/events/{id}/party-stock e "Reabastecer" em
| POST /api/admin/events/{id}/party-items/{itemId}/stock. BR-104 (o que resta) e BR-106 (retirar só o que está livre).
*/

beforeEach(function () {
    config(['features.events' => true]);
    Carbon::setTestNow('2026-11-10 12:00:00');
});

afterEach(fn () => Carbon::setTestNow());

/**
 * Uma confraternização com Refrigerante (10) e Carne (2); Ana leva 3 refrigerantes e contribui por Pix, Bruno leva as
 * 2 carnes e mais 1 acompanhante.
 *
 * @return array{0: Event, 1: PartyItem, 2: PartyItem}
 */
function stockScenario(?MinistryGroup $ministry = null): array
{
    $event = Event::factory()->published()->party(['pix_slots' => 5])->create([
        'starts_at' => '2026-12-12 22:00:00',
        'ministry_id' => ($ministry ?? MinistryGroup::factory()->create())->getKey(),
    ]);
    $soda = $event->partyItems()->create(['name' => 'Refrigerante', 'category' => 'BEBIDA', 'quantity' => 10, 'position' => 0]);
    $meat = $event->partyItems()->create(['name' => 'Carne', 'category' => 'COMIDA', 'quantity' => 2, 'position' => 1]);

    $ana = EventRegistration::factory()->create(['event_id' => $event->id, 'participant_name' => 'Ana Souza', 'phone' => '+5531999998888', 'party_people' => 1, 'party_pix_cents' => 4000]);
    $bruno = EventRegistration::factory()->create(['event_id' => $event->id, 'participant_name' => 'Bruno Lima', 'phone' => '+5531988887777', 'party_people' => 2]);
    DB::table('event_registration_items')->insert([
        ['registration_id' => $ana->id, 'item_id' => $soda->id, 'quantity' => 3],
        ['registration_id' => $bruno->id, 'item_id' => $meat->id, 'quantity' => 2],
    ]);

    return [$event, $soda, $meat];
}

it('mostra o que resta de cada item, quem escolheu, o Pix, as pessoas e o que cada inscrição leva', function () {
    [$event, $soda, $meat] = stockScenario();
    asStaff('COMUNICACAO');

    $data = getJson("/api/admin/events/{$event->id}/party-stock")->assertOk()->assertHeader('Cache-Control', 'no-store, private')->json('data');

    expect($data['can_manage'])->toBeTrue()
        ->and($data['items'][0])->toMatchArray(['id' => $soda->id, 'quantity' => 10, 'used' => 3, 'remaining' => 7, 'excess' => 0])
        ->and($data['items'][0]['choices'])->toBe([['registration_id' => $data['registrations'][0]['registration_id'], 'name' => 'Ana Souza', 'phone' => '+5531999998888', 'quantity' => 3]])
        ->and($data['items'][1])->toMatchArray(['id' => $meat->id, 'used' => 2, 'remaining' => 0])
        ->and($data['pix'])->toMatchArray(['enabled' => true, 'amount_cents' => 4000, 'slots' => 5, 'used' => 1, 'remaining' => 4])
        ->and($data['people'])->toBe(['count' => 3, 'limit' => null, 'registrations' => 2])
        ->and($data['registrations'][1])->toMatchArray(['name' => 'Bruno Lima', 'people' => 2, 'pix_cents' => null, 'items' => [['id' => $meat->id, 'name' => 'Carne', 'quantity' => 2]]]);
});

it('quem só lê inscritos vê o estoque, mas não reabastece', function () {
    [$event, $soda] = stockScenario();
    asStaff('SECRETARIA');

    getJson("/api/admin/events/{$event->id}/party-stock")->assertOk()->assertJsonPath('data.can_manage', false);
    postJson("/api/admin/events/{$event->id}/party-items/{$soda->id}/stock", ['operation' => 'ADD', 'units' => 1])->assertForbidden();
});

it('quem não lê inscritos não vê o estoque; o líder de outro ministério recebe 404', function () {
    [$event] = stockScenario();

    asStaff('TESOURARIA');
    getJson("/api/admin/events/{$event->id}/party-stock")->assertForbidden();

    asStaff('LIDER_MINISTERIO');
    getJson("/api/admin/events/{$event->id}/party-stock")->assertNotFound();
});

it('evento que não é confraternização não tem estoque', function () {
    $event = Event::factory()->published()->create();
    asStaff('COMUNICACAO');

    getJson("/api/admin/events/{$event->id}/party-stock")->assertNotFound();
});

it('reabastece acrescentando unidades e grava a auditoria sem dado pessoal', function () {
    [$event, $soda] = stockScenario();
    asStaff('COMUNICACAO');

    postJson("/api/admin/events/{$event->id}/party-items/{$soda->id}/stock", ['operation' => 'ADD', 'units' => 5])
        ->assertOk()->assertJsonPath('data', ['id' => $soda->id, 'name' => 'Refrigerante', 'quantity' => 15, 'used' => 3, 'remaining' => 12]);

    $audit = AuditLog::query()->where('action', 'event.stock_added')->sole();
    expect($audit->resource_id)->toBe((string) $event->id)
        ->and($audit->changes)->toEqual(['item_id' => $soda->id, 'item' => 'Refrigerante', 'before' => 10, 'after' => 15]);
});

it('BR-106 retira só as unidades que ninguém escolheu', function () {
    [$event, $soda, $meat] = stockScenario();
    asStaff('COMUNICACAO');

    postJson("/api/admin/events/{$event->id}/party-items/{$soda->id}/stock", ['operation' => 'REMOVE', 'units' => 8])
        ->assertConflict()->assertJsonPath('error.code', 'PARTY_STOCK_IN_USE')
        ->assertJsonPath('error.message', 'Só dá para retirar até 7: o restante já foi escolhido.');

    postJson("/api/admin/events/{$event->id}/party-items/{$meat->id}/stock", ['operation' => 'REMOVE', 'units' => 1])
        ->assertConflict()->assertJsonPath('error.message', 'Não há unidades livres para retirar: todas já foram escolhidas.');

    postJson("/api/admin/events/{$event->id}/party-items/{$soda->id}/stock", ['operation' => 'REMOVE', 'units' => 7])
        ->assertOk()->assertJsonPath('data.quantity', 3)->assertJsonPath('data.remaining', 0);

    expect(AuditLog::query()->where('action', 'event.stock_removed')->count())->toBe(1);
});

it('valida a operação e as unidades', function (array $body, string $field) {
    [$event, $soda] = stockScenario();
    asStaff('COMUNICACAO');

    postJson("/api/admin/events/{$event->id}/party-items/{$soda->id}/stock", $body)->assertUnprocessable()->assertFieldErrors([$field]);
})->with([
    'sem operação' => [['units' => 1], 'operation'],
    'operação inválida' => [['operation' => 'SOMAR', 'units' => 1], 'operation'],
    'zero unidades' => [['operation' => 'ADD', 'units' => 0], 'units'],
    'unidades demais' => [['operation' => 'ADD', 'units' => 1000], 'units'],
]);

it('o item precisa ser do evento da URL', function () {
    [$event] = stockScenario();
    [, $otherItem] = stockScenario();
    asStaff('COMUNICACAO');

    postJson("/api/admin/events/{$event->id}/party-items/{$otherItem->id}/stock", ['operation' => 'ADD', 'units' => 1])->assertNotFound();
});

it('com FEATURE_EVENTS desligada as rotas do estoque respondem 404', function () {
    [$event, $soda] = stockScenario();
    config(['features.events' => false]);
    asStaff('COMUNICACAO');

    getJson("/api/admin/events/{$event->id}/party-stock")->assertNotFound();
    postJson("/api/admin/events/{$event->id}/party-items/{$soda->id}/stock", ['operation' => 'ADD', 'units' => 1])->assertNotFound();
});
