<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Database Strategy → inventory_items (ADR-029). O item nunca é excluído; o saldo só muda por movimentação (BR-091).
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('inventory_items', function (Blueprint $table) {
            $table->id();
            $table->string('name', 120);
            $table->string('name_normalized', 120); // minúsculas, sem acentos (BR-090)
            $table->string('category', 30);
            $table->string('kind', 20);
            $table->string('unit', 20);
            $table->string('location', 120)->nullable();
            $table->unsignedInteger('minimum_quantity')->nullable(); // NULL = sem mínimo (BR-099)
            $table->string('conservation_state', 20)->nullable(); // só patrimônio (BR-100)
            $table->text('notes')->nullable(); // até 1.000 caracteres
            $table->unsignedInteger('quantity')->default(0);
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('version')->default(1); // edição concorrente (BR-097)
            $table->dateTime('last_movement_at')->nullable();
            $table->unsignedBigInteger('created_by');
            $table->unsignedBigInteger('updated_by');
            $table->dateTime('created_at')->nullable();
            $table->dateTime('updated_at')->nullable();

            $table->unique('name_normalized', 'uq_inventory_items_name');
            $table->index(['is_active', 'category', 'name_normalized'], 'idx_inventory_items_list');
            $table->index('location', 'idx_inventory_items_location');
            $table->foreign('created_by', 'fk_inventory_items_created_by')
                ->references('id')->on('users')->restrictOnDelete();
            $table->foreign('updated_by', 'fk_inventory_items_updated_by')
                ->references('id')->on('users')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_items');
    }
};
