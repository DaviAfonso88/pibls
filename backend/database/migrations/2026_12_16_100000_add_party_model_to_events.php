<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// ADR-031: o evento de confraternização (modelo `FESTA`). Migration *expand*: os eventos que já existem ficam no modelo
// `PADRAO`, com o formulário dinâmico de sempre, e as inscrições deles não ganham dado novo.
//
// - `events.form_model` e `events.party_config` (as regras da Festa: Pix, acompanhantes, faixas etárias, limite de pessoas);
// - `event_party_items`: os itens que o evento precisa, com o total de unidades (o estoque);
// - `event_registrations.party_people` e `party_pix_cents`: quantas pessoas a inscrição leva e se contribui por Pix;
// - `event_registration_items`: quantas unidades de cada item a inscrição leva. Sai junto com a inscrição cancelada
//   (BR-034), o que devolve o item ao estoque; o item escolhido não pode ser apagado do evento (BR-107).
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('events', function (Blueprint $table) {
            $table->string('form_model', 10)->default('PADRAO')->after('form_schema');
            $table->json('party_config')->nullable()->after('form_model');
        });

        Schema::create('event_party_items', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('event_id');
            $table->string('name', 60);
            $table->string('category', 10);
            $table->unsignedInteger('quantity');
            $table->unsignedSmallInteger('position')->default(0);
            $table->dateTime('created_at')->nullable();
            $table->dateTime('updated_at')->nullable();

            $table->unique(['event_id', 'name'], 'uq_event_party_items_name');
            $table->foreign('event_id', 'fk_event_party_items_event')
                ->references('id')->on('events')->cascadeOnDelete();
        });

        Schema::table('event_registrations', function (Blueprint $table) {
            $table->unsignedTinyInteger('party_people')->nullable()->after('answers');
            $table->unsignedInteger('party_pix_cents')->nullable()->after('party_people');
        });

        Schema::create('event_registration_items', function (Blueprint $table) {
            $table->unsignedBigInteger('registration_id');
            $table->unsignedBigInteger('item_id');
            $table->unsignedSmallInteger('quantity');

            $table->primary(['registration_id', 'item_id']);
            $table->index('item_id', 'idx_event_registration_items_item');
            $table->foreign('registration_id', 'fk_event_registration_items_registration')
                ->references('id')->on('event_registrations')->cascadeOnDelete();
            $table->foreign('item_id', 'fk_event_registration_items_item')
                ->references('id')->on('event_party_items')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('event_registration_items');

        Schema::table('event_registrations', function (Blueprint $table) {
            $table->dropColumn(['party_people', 'party_pix_cents']);
        });

        Schema::dropIfExists('event_party_items');

        Schema::table('events', function (Blueprint $table) {
            $table->dropColumn(['form_model', 'party_config']);
        });
    }
};
