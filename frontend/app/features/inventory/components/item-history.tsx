import { useInfiniteQuery } from "@tanstack/react-query";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowDownToLineIcon,
  ArrowUpFromLineIcon,
  ClipboardCheckIcon,
  PackagePlusIcon,
  PencilIcon,
  PlusIcon,
  type LucideIcon,
} from "lucide-react";
import { useRef } from "react";
import { formatDateTime, formatInteger } from "~/shared/format";
import { isApiError } from "~/shared/http/errors";
import { messages } from "~/shared/messages";
import { Button } from "~/shared/ui/button";
import { ErrorState } from "~/shared/ui/error-state";
import { LoadingBlock } from "~/shared/ui/loading-block";
import { Spinner } from "~/shared/ui/spinner";
import {
  HISTORY_FIELDS,
  inventoryHistoryQuery,
  type FieldValue,
  type HistoryField,
  type InventoryHistoryEntry,
  type InventoryItem,
} from "../api";
import {
  CONSERVATION_STATES,
  INVENTORY_CATEGORIES,
  INVENTORY_ITEM_KINDS,
  INVENTORY_UNITS,
  authorName,
  categoryLabels,
  conservationLabels,
  formatSignedQuantity,
  historyKindLabels,
  itemKindLabels,
  unitLabels,
  type InventoryHistoryKind,
  type InventoryUnit,
} from "../labels";
import { inventoryMessages } from "../messages";

const { history: text } = inventoryMessages;

const KIND_ICONS: Record<InventoryHistoryKind, LucideIcon> = {
  CADASTRO: PlusIcon,
  ALTERACAO: PencilIcon,
  DESATIVACAO: ArchiveIcon,
  REATIVACAO: ArchiveRestoreIcon,
  SALDO_INICIAL: PackagePlusIcon,
  ENTRADA: ArrowDownToLineIcon,
  SAIDA: ArrowUpFromLineIcon,
  AJUSTE: ClipboardCheckIcon,
};

/** O rótulo de um código de lista fixa; um código que a tela não conhece aparece como veio. */
function translate<T extends string>(
  codes: readonly T[],
  labels: Record<T, string>,
  value: string,
): string {
  const code = codes.find((candidate) => candidate === value);
  return code === undefined ? value : labels[code];
}

function describeValue(field: HistoryField, value: FieldValue): string {
  if (value === null || value === "") return text.emptyValue;
  if (typeof value === "number") return formatInteger(value);

  switch (field) {
    case "category":
      return text.quoted(translate(INVENTORY_CATEGORIES, categoryLabels, value));
    case "kind":
      return text.quoted(translate(INVENTORY_ITEM_KINDS, itemKindLabels, value));
    case "unit":
      return text.quoted(translate(INVENTORY_UNITS, unitLabels, value));
    case "conservation_state":
      return text.quoted(translate(CONSERVATION_STATES, conservationLabels, value));
    default:
      return text.quoted(value);
  }
}

/** Uma frase por campo alterado, sempre na ordem do formulário. */
function changeLines(entry: InventoryHistoryEntry): string[] {
  return HISTORY_FIELDS.flatMap((field) => {
    const change = entry.changes?.[field];
    return change === undefined
      ? []
      : [
          text.changed(
            text.fields[field],
            describeValue(field, change.before),
            describeValue(field, change.after),
          ),
        ];
  });
}

function EntryDetails({ entry, unit }: { entry: InventoryHistoryEntry; unit: InventoryUnit }) {
  if (entry.kind === "CADASTRO") return <p className="m-0">{text.created}</p>;

  if (entry.kind === "ALTERACAO") {
    return (
      <>
        {changeLines(entry).map((line) => (
          <p key={line} className="m-0 break-words whitespace-pre-line">
            {line}
          </p>
        ))}
      </>
    );
  }

  const { quantity_delta: delta, balance_before: before, balance_after: after, note } = entry;
  if (delta == null || before == null || after == null) return null;

  return (
    <>
      <p className="m-0 flex flex-wrap items-baseline gap-x-2.5 tabular-nums">
        <span className="font-extrabold">{formatSignedQuantity(delta, unit)}</span>
        <span className="text-muted-foreground">
          {text.balance(formatInteger(before), formatInteger(after))}
        </span>
      </p>
      {note ? <p className="m-0 break-words whitespace-pre-line">{note}</p> : null}
    </>
  );
}

/**
 * O histórico do item (contracts/admin-screens.md §3): quem fez o quê e quando, do mais recente para o mais antigo. Só
 * leitura: nenhuma ocorrência se altera ou se apaga (BR-098). As quantidades aparecem na unidade atual do item.
 */
export function ItemHistory({ item }: { item: InventoryItem }) {
  const query = useInfiniteQuery(inventoryHistoryQuery(item.id));
  // Posição da primeira ocorrência pedida em "Ver anteriores": o foco vai para ela quando chegar
  const focusFrom = useRef<number | null>(null);
  // Um lançamento feito entre duas páginas desloca as linhas: a mesma pode voltar na página seguinte
  const entries = [
    ...new Map(
      query.data?.pages.flatMap((page) => page.data).map((entry) => [entry.id, entry]),
    ).values(),
  ];

  return (
    <section aria-labelledby="i-historico" className="flex flex-col gap-3">
      <h2 id="i-historico" className="m-0 text-2xl font-extrabold tracking-tight">
        {text.title}
      </h2>

      {query.data === undefined ? (
        query.isError ? (
          <ErrorState
            headingLevel="h3"
            title={text.loadError}
            message={isApiError(query.error) ? query.error.message : messages.errors.generic}
            onRetry={() => void query.refetch()}
            retrying={query.isFetching}
          />
        ) : (
          <LoadingBlock count={3} />
        )
      ) : (
        <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
          {entries.map((entry, index) => {
            const Icon = KIND_ICONS[entry.kind];
            return (
              <li
                key={entry.id}
                tabIndex={-1}
                ref={(element) => {
                  if (element !== null && focusFrom.current === index) {
                    focusFrom.current = null;
                    element.focus();
                  }
                }}
                className="flex gap-3 rounded-[14px] border border-border bg-card p-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <h3 className="m-0 text-base font-extrabold">{historyKindLabels[entry.kind]}</h3>
                  <EntryDetails entry={entry} unit={item.unit} />
                  <p className="m-0 text-sm text-muted-foreground">
                    {text.by(authorName(entry.actor), formatDateTime(entry.created_at))}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {query.hasNextPage ? (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="self-start"
          disabled={query.isFetchingNextPage}
          onClick={() => {
            focusFrom.current = entries.length;
            void query.fetchNextPage();
          }}
        >
          {query.isFetchingNextPage ? (
            <Spinner aria-hidden="true" data-icon="inline-start" />
          ) : null}
          {text.older}
        </Button>
      ) : null}
      {query.isFetchNextPageError ? (
        <p role="alert" className="m-0 font-semibold text-destructive">
          {text.loadError}
        </p>
      ) : null}
    </section>
  );
}
