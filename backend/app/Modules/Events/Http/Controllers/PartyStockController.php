<?php

declare(strict_types=1);

namespace App\Modules\Events\Http\Controllers;

use App\Modules\Events\Actions\AdjustPartyStock;
use App\Modules\Events\Actions\ShowPartyStock;
use App\Modules\Events\Http\Requests\AdjustPartyStockRequest;
use App\Modules\Events\Models\Event;
use App\Modules\Events\Models\EventRegistration;
use App\Modules\Events\Models\PartyItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/**
 * O estoque da confraternização no painel (ADR-031). Ver é de quem lê os inscritos do evento (traz nomes e telefones, como
 * a lista de inscritos); reabastecer é de quem altera o evento. Evento de outro modelo não tem estoque: 404.
 */
final class PartyStockController
{
    /** `GET /api/admin/events/{id}/party-stock`. */
    public function show(Request $request, Event $event, ShowPartyStock $show): JsonResponse
    {
        Gate::authorize('viewAny', [EventRegistration::class, $event]);
        abort_unless($event->isParty(), 404);

        $user = $request->user();

        return response()
            ->json(['data' => [
                ...$show($event),
                'can_manage' => $user !== null && Gate::forUser($user)->allows('manage', $event),
            ]])
            ->header('Cache-Control', 'no-store');
    }

    /** `POST /api/admin/events/{id}/party-items/{itemId}/stock`: acrescenta ou retira unidades (BR-106). */
    public function adjust(AdjustPartyStockRequest $request, Event $event, PartyItem $partyItem, AdjustPartyStock $adjust): JsonResponse
    {
        return response()->json(['data' => $adjust($event, $partyItem, $request->removes(), $request->integer('units'))]);
    }
}
