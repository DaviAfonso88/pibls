<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Database Strategy → inventory_history (ADR-029). Só inclusão (BR-098) e sem expiração: não tem dado do público.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('inventory_history', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('item_id');
            $table->string('kind', 20);
            $table->integer('quantity_delta')->nullable(); // só movimentação, com sinal
            $table->unsignedInteger('balance_before')->nullable();
            $table->unsignedInteger('balance_after')->nullable();
            $table->string('note', 500)->nullable(); // BR-094; nunca vai para log, Sentry ou auditoria
            $table->json('changes')->nullable(); // só ocorrência de cadastro: {campo: {before, after}}
            $table->unsignedBigInteger('actor_user_id');
            $table->dateTime('created_at');

            $table->index(['item_id', 'id'], 'idx_inventory_history_item');
            $table->index(['kind', 'created_at'], 'idx_inventory_history_kind_date');
            $table->index(['actor_user_id', 'created_at'], 'idx_inventory_history_actor');
            $table->index('created_at', 'idx_inventory_history_date');
            $table->foreign('item_id', 'fk_inventory_history_item')
                ->references('id')->on('inventory_items')->restrictOnDelete();
            $table->foreign('actor_user_id', 'fk_inventory_history_actor')
                ->references('id')->on('users')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_history');
    }
};
