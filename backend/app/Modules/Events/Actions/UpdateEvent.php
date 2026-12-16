<?php

declare(strict_types=1);

namespace App\Modules\Events\Actions;

use App\Modules\Access\Models\User;
use App\Modules\Events\Enums\EventFormModel;
use App\Modules\Events\Models\Event;
use App\Modules\Events\ValueObjects\FormSchema;
use App\Modules\Events\ValueObjects\PartyConfig;
use App\Modules\Events\ValueObjects\PartyItemList;
use App\Modules\Platform\Audit\AuditAction;
use App\Modules\Platform\Audit\AuditLogger;
use App\Modules\Platform\DomainEvents\PublicContentChanged;
use App\Shared\Http\BusinessRuleException;
use Illuminate\Support\Facades\DB;

/**
 * Altera um evento (CAP-12). Só os campos enviados mudam; a descrição, quando vem, é sanitizada de novo e o resumo refeito.
 *
 * - Datas: o resultado final precisa ser coerente (BR-025, BR-026), mesmo mudando só uma delas.
 * - Vagas: nunca abaixo do número de inscritos (BR-027).
 * - Formulário: remover campo ou trocar o tipo de um campo com inscrições existentes exige `confirm_schema_change` (BR-029).
 * - Modelo do formulário (ADR-031): só muda sem inscrições (BR-109). A confraternização pede sempre o nome e o telefone,
 *   não tem perguntas dinâmicas e sincroniza os itens com a linha do evento travada (BR-107); ao voltar para o padrão,
 *   as regras e os itens dela saem.
 * - `is_published` publica ou despublica; "Encerrar inscrições" é `registration_deadline` = agora.
 * - A página inicial é regenerada uma vez só, e só se o evento está ou estava publicado.
 */
final class UpdateEvent
{
    public function __construct(
        private readonly PrepareEventFields $prepare,
        private readonly EnsureEventSlugIsFree $ensureSlugIsFree,
        private readonly AssertEventDates $assertDates,
        private readonly PublishEvent $publish,
        private readonly UnpublishEvent $unpublish,
        private readonly SyncPartyItems $syncPartyItems,
        private readonly AuditLogger $audit,
    ) {}

    /**
     * @param  array<string, mixed>  $changes  `title`, `slug`, `ministry_id` (nulo = sem ministério), `description`, `starts_at`,
     *                                         `ends_at`, `location`, `max_spots`, `registration_deadline`, `has_minors`,
     *                                         `asks_participant_name`, `asks_phone`, `asks_email`, `is_published`,
     *                                         `form_schema` (um `FormSchema`), `form_model`, `party_config` e
     *                                         `party_items`; datas em UTC
     */
    public function __invoke(Event $event, array $changes, bool $confirmSchemaChange, User $actor): SavedEvent
    {
        if (isset($changes['slug'])) {
            ($this->ensureSlugIsFree)((string) $changes['slug'], (int) $event->getKey());
        }

        $this->assertCoherentDates($event, $changes);
        $changes = $this->applyFormModel($event, $changes);
        $this->assertRegistrationRules($event, $changes, $confirmSchemaChange);

        $derived = array_key_exists('description', $changes)
            ? ($this->prepare)((string) $changes['description'])
            : ['fields' => [], 'sanitizationWarning' => false];

        $plain = array_diff_key($changes, ['description' => true, 'form_schema' => true, 'is_published' => true, 'party_config' => true, 'party_items' => true]);

        return $this->ensureSlugIsFree->guard(function () use ($event, $changes, $plain, $derived, $actor): SavedEvent {
            return DB::transaction(function () use ($event, $changes, $plain, $derived, $actor): SavedEvent {
                $wasPublished = $event->is_published;
                $before = ['slug' => $event->slug, 'title' => $event->title, 'ministry_id' => $event->ministry_id];

                $event->fill([...$plain, ...$derived['fields']]);
                if (isset($changes['form_schema']) && $changes['form_schema'] instanceof FormSchema) {
                    $event->form_schema = $changes['form_schema']->toArray();
                }
                if (array_key_exists('party_config', $changes)) {
                    $config = $changes['party_config'];
                    $event->party_config = $config instanceof PartyConfig ? $config->toArray() : null;
                }

                $itemsChanged = $this->syncItems($event, $changes);
                $changed = array_values(array_diff(array_keys($event->getDirty()), ['excerpt']));
                if ($itemsChanged) {
                    $changed[] = 'party_items';
                }

                if ($changed !== []) {
                    $event->updated_by = $actor->getKey();
                    $event->save();

                    $this->audit->record(AuditAction::EventUpdated, 'event', $event->getKey(), [
                        'fields' => $changed,
                        'before' => $before,
                        'after' => ['slug' => $event->slug, 'title' => $event->title, 'ministry_id' => $event->ministry_id],
                    ]);
                }

                $publicationChanged = $this->applyPublication($event, $changes, $actor);

                if (($changed !== [] || $publicationChanged) && ($wasPublished || $event->is_published)) {
                    event(new PublicContentChanged(['home']));
                }

                return new SavedEvent($event, $derived['sanitizationWarning']);
            });
        });
    }

    /**
     * O modelo do formulário (ADR-031). Trocar de modelo só sem inscrições (BR-109). Na confraternização, o nome e o
     * telefone ficam sempre pedidos e as perguntas dinâmicas saem; ao virar confraternização sem mandar as regras, valem
     * as padrão. Ao voltar para o padrão, as regras e os itens dela saem.
     *
     * @param  array<string, mixed>  $changes
     * @return array<string, mixed>
     */
    private function applyFormModel(Event $event, array $changes): array
    {
        $target = $changes['form_model'] ?? $event->form_model;
        $switching = $target !== $event->form_model;

        if ($switching && $event->registrations()->exists()) {
            throw new BusinessRuleException('FORM_MODEL_LOCKED', __('business.BR-109'));
        }

        if ($target === EventFormModel::Party) {
            $changes['asks_participant_name'] = true;
            $changes['asks_phone'] = true;
            unset($changes['form_schema']);

            if ($switching) {
                $changes['form_schema'] = FormSchema::from([]);
                $changes['party_config'] ??= PartyConfig::defaults();
                $changes['party_items'] ??= PartyItemList::from([]);
            }

            return $changes;
        }

        // Padrão: o que for de confraternização no pedido é ignorado; ao sair dela, as regras e os itens saem
        unset($changes['party_config'], $changes['party_items']);
        if ($switching) {
            $changes['party_config'] = null;
            $changes['party_items'] = PartyItemList::from([]);
        }

        return $changes;
    }

    /**
     * Os itens da confraternização, sob a trava do evento: a mesma das inscrições (BR-104, BR-107).
     *
     * @param  array<string, mixed>  $changes
     */
    private function syncItems(Event $event, array $changes): bool
    {
        $items = $changes['party_items'] ?? null;

        if (! $items instanceof PartyItemList) {
            return false;
        }

        Event::query()->whereKey($event->getKey())->lockForUpdate()->first();

        return ($this->syncPartyItems)($event, $items);
    }

    /**
     * @param  array<string, mixed>  $changes
     */
    private function applyPublication(Event $event, array $changes, User $actor): bool
    {
        if (! array_key_exists('is_published', $changes)) {
            return false;
        }

        return $changes['is_published'] === true
            ? ($this->publish)($event, $actor, refreshSnapshots: false)
            : ($this->unpublish)($event, $actor, refreshSnapshots: false);
    }

    /**
     * @param  array<string, mixed>  $changes
     */
    private function assertCoherentDates(Event $event, array $changes): void
    {
        if (array_intersect_key($changes, ['starts_at' => true, 'ends_at' => true, 'registration_deadline' => true]) === []) {
            return;
        }

        ($this->assertDates)(
            $changes['starts_at'] ?? $event->starts_at,
            array_key_exists('ends_at', $changes) ? $changes['ends_at'] : $event->ends_at,
            array_key_exists('registration_deadline', $changes) ? $changes['registration_deadline'] : $event->registration_deadline,
        );
    }

    /**
     * @param  array<string, mixed>  $changes
     */
    private function assertRegistrationRules(Event $event, array $changes, bool $confirmSchemaChange): void
    {
        $touchesSpots = isset($changes['max_spots']);
        $touchesSchema = isset($changes['form_schema']) && $changes['form_schema'] instanceof FormSchema;

        if (! $touchesSpots && ! $touchesSchema) {
            return;
        }

        $registrations = $event->registrations()->count();

        if ($touchesSpots && $changes['max_spots'] < $registrations) {
            throw new BusinessRuleException(
                'SPOTS_BELOW_REGISTRATIONS',
                $registrations === 1
                    ? 'Já existe 1 inscrito; o número de vagas não pode ser menor.'
                    : str_replace('N inscritos', "{$registrations} inscritos", __('business.BR-027')),
            );
        }

        if ($touchesSchema && $registrations > 0 && ! $confirmSchemaChange) {
            $broken = $changes['form_schema']->breakingChangesFrom(FormSchema::from($event->form_schema));

            if ($broken !== []) {
                throw new BusinessRuleException(
                    'SCHEMA_CHANGE_NEEDS_CONFIRMATION',
                    __('business.BR-029'),
                    array_map(fn (string $key): array => ['field' => 'form_schema', 'code' => $key, 'message' => __('business.BR-029')], $broken),
                );
            }
        }
    }
}
