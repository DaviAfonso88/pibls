import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftIcon, PencilIcon } from "lucide-react";
import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { formatDateTime } from "~/shared/format";
import { isApiError } from "~/shared/http/errors";
import { messages } from "~/shared/messages";
import { Button } from "~/shared/ui/button";
import { buttonClassName } from "~/shared/ui/button-variants";
import { ConfirmDialog } from "~/shared/ui/confirm-dialog";
import { LoadingBlock } from "~/shared/ui/loading-block";
import { Spinner } from "~/shared/ui/spinner";
import { StatusBadge } from "~/shared/ui/status-badge";
import {
  deleteInventoryItem,
  inventoryHistoryKey,
  inventoryItemKey,
  inventorySummaryKey,
  inventoryItemQuery,
  setInventoryItemActive,
  type InventoryItem,
} from "../api";
import {
  authorName,
  categoryLabels,
  conservationLabels,
  formatQuantity,
  itemKindLabels,
} from "../labels";
import { inventoryMessages } from "../messages";
import type { MovementType } from "../schemas";
import { ItemHistory } from "./item-history";
import { ItemLoadError, ItemNotFound } from "./item-load";
import { MovementDialog } from "./movement-dialog";
import { RestockBadge } from "./restock-badge";

const { detail: text, badges } = inventoryMessages;

const errorMessage = (error: unknown): string =>
  isApiError(error) ? error.message : messages.errors.generic;

/** Desativar (só com saldo zero, BR-096, com confirmação) ou reativar (BR-095). */
function ActivationAction({ item }: { item: InventoryItem }) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  const change = useMutation({
    mutationFn: (active: boolean) => setInventoryItemActive(item.id, active),
    onSuccess: async (saved) => {
      queryClient.setQueryData(inventoryItemKey(saved.id), saved);
      toast.success(saved.is_active ? text.reactivated : text.deactivated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["inventory", "items"] }),
        queryClient.invalidateQueries({ queryKey: inventoryHistoryKey(saved.id) }),
        queryClient.invalidateQueries({ queryKey: inventorySummaryKey }),
      ]);
    },
  });

  if (!item.is_active) {
    return (
      <Button
        type="button"
        size="lg"
        disabled={change.isPending}
        onClick={() =>
          change.mutate(true, { onError: (error) => toast.error(errorMessage(error)) })
        }
      >
        {change.isPending ? <Spinner aria-hidden="true" data-icon="inline-start" /> : null}
        {text.reactivate}
      </Button>
    );
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="lg"
        onClick={() => {
          setRefusal(null);
          setConfirming(true);
        }}
      >
        {text.deactivate}
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={text.deactivateTitle(item.name)}
        description={
          <>
            {text.deactivateBody}
            <span role="alert" className="mt-3 block font-semibold text-destructive empty:hidden">
              {refusal}
            </span>
          </>
        }
        confirmLabel={text.deactivate}
        onConfirm={async () => {
          setRefusal(null);
          try {
            await change.mutateAsync(false);
          } catch (error) {
            setRefusal(errorMessage(error));
            throw error;
          }
        }}
      />
    </>
  );
}

/** Excluir o cadastro feito por engano, com confirmação; item com movimentação é recusado no diálogo (BR-102). */
function DeleteAction({ item }: { item: InventoryItem }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  const remove = useMutation({
    mutationFn: () => deleteInventoryItem(item.id),
    onSuccess: async () => {
      toast.success(text.removed);
      // Sai da tela antes de esquecer o item: com ela aberta, a consulta voltaria a buscá-lo
      await navigate("/admin/almoxarifado", { replace: true });
      queryClient.removeQueries({ queryKey: inventoryItemKey(item.id) });
      queryClient.removeQueries({ queryKey: inventoryHistoryKey(item.id) });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["inventory", "items"] }),
        queryClient.invalidateQueries({ queryKey: ["inventory", "movements"] }),
        queryClient.invalidateQueries({ queryKey: inventorySummaryKey }),
      ]);
    },
  });

  return (
    <>
      <Button
        type="button"
        variant="destructive"
        size="lg"
        onClick={() => {
          setRefusal(null);
          setConfirming(true);
        }}
      >
        {text.remove}
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={text.removeTitle(item.name)}
        description={
          <>
            {text.removeBody}
            <span role="alert" className="mt-3 block font-semibold text-destructive empty:hidden">
              {refusal}
            </span>
          </>
        }
        confirmLabel={text.remove}
        destructive
        onConfirm={async () => {
          setRefusal(null);
          try {
            await remove.mutateAsync();
          } catch (error) {
            setRefusal(errorMessage(error));
            throw error;
          }
        }}
      />
    </>
  );
}

const MOVEMENT_ACTIONS: readonly { type: MovementType; label: string }[] = [
  { type: "ENTRADA", label: text.entry },
  { type: "SAIDA", label: text.exit },
  { type: "AJUSTE", label: text.adjustment },
];

/** Os três botões que mudam o saldo (BR-091). Item inativo não aceita movimentação (BR-095). */
function MovementActions({ item }: { item: InventoryItem }) {
  const origin = useRef<HTMLButtonElement | null>(null);
  // `session` troca a cada abertura: o diálogo começa sempre vazio
  const [dialog, setDialog] = useState<{ type: MovementType; session: number; open: boolean }>({
    type: "ENTRADA",
    session: 0,
    open: false,
  });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
        {MOVEMENT_ACTIONS.map(({ type, label }) => (
          <Button
            key={type}
            type="button"
            size="lg"
            variant={type === "AJUSTE" ? "outline" : "default"}
            disabled={!item.is_active}
            aria-describedby={item.is_active ? undefined : "i-movimentar-inativo"}
            onClick={(event) => {
              origin.current = event.currentTarget;
              setDialog((current) => ({ type, session: current.session + 1, open: true }));
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      {item.is_active ? null : (
        <p id="i-movimentar-inativo" className="m-0 text-sm font-semibold text-muted-foreground">
          {text.reactivateToMove}
        </p>
      )}
      {dialog.session > 0 ? (
        <MovementDialog
          key={dialog.session}
          item={item}
          type={dialog.type}
          open={dialog.open}
          onClose={() => setDialog((current) => ({ ...current, open: false }))}
          returnFocus={origin}
        />
      ) : null}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-sm font-bold text-muted-foreground">{label}</dt>
      <dd className="m-0 break-words whitespace-pre-line">{value}</dd>
    </div>
  );
}

/**
 * O item aberto (contracts/admin-screens.md §3): o saldo em destaque, os dados e quem cadastrou e alterou. `canWrite` só
 * decide o que a tela oferece; a API recusa de qualquer jeito (BR-076).
 */
export function ItemDetail({ id, canWrite }: { id: number; canWrite: boolean }) {
  const query = useQuery(inventoryItemQuery(id));
  const item = query.data;

  if (item === undefined) {
    if (isApiError(query.error) && query.error.status === 404) return <ItemNotFound />;
    if (query.isError) {
      return <ItemLoadError onRetry={() => void query.refetch()} retrying={query.isFetching} />;
    }
    return <LoadingBlock count={4} className="mx-auto max-w-3xl" />;
  }

  const empty = inventoryMessages.notAvailableName;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <title>{`${item.name} — Painel PIBLS`}</title>
      <Link
        to="/admin/almoxarifado"
        className="inline-flex min-h-11 items-center gap-1.5 self-start font-bold"
      >
        <ArrowLeftIcon aria-hidden="true" className="size-4" />
        {text.backToList}
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col items-start gap-2">
          <h1 className="m-0 text-[28px] leading-tight font-extrabold tracking-tight wrap-anywhere">
            {item.name}
          </h1>
          <div className="flex flex-wrap gap-2">
            <StatusBadge tone="info">{categoryLabels[item.category]}</StatusBadge>
            <StatusBadge tone="info">{itemKindLabels[item.kind]}</StatusBadge>
            {item.needs_restock ? <RestockBadge /> : null}
            {item.is_active ? null : <StatusBadge>{badges.inactive}</StatusBadge>}
          </div>
        </div>
        {canWrite ? (
          <div className="flex flex-wrap gap-2.5">
            <Link
              to={`/admin/almoxarifado/${item.id}/editar`}
              className={buttonClassName({ size: "lg", variant: "outline", className: "gap-2" })}
            >
              <PencilIcon aria-hidden="true" className="size-4" />
              {text.edit}
            </Link>
            <ActivationAction item={item} />
            <DeleteAction item={item} />
          </div>
        ) : null}
      </header>

      <section className="flex flex-col gap-5 rounded-[14px] border border-border bg-card p-5">
        <div className="flex flex-col gap-0.5">
          <h2 className="m-0 text-sm font-bold text-muted-foreground">{text.quantity}</h2>
          <p className="m-0 text-[34px] leading-tight font-extrabold tabular-nums">
            {formatQuantity(item.quantity, item.unit)}
          </p>
        </div>
        {canWrite ? <MovementActions item={item} /> : null}
        <dl className="m-0 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Fact
            label={text.minimum}
            value={
              item.minimum_quantity == null
                ? empty
                : formatQuantity(item.minimum_quantity, item.unit)
            }
          />
          <Fact label={text.location} value={item.location ?? empty} />
          {item.kind === "PATRIMONIO" ? (
            <Fact
              label={text.conservation}
              value={item.conservation_state ? conservationLabels[item.conservation_state] : empty}
            />
          ) : null}
          <Fact label={text.notes} value={item.notes ?? empty} />
        </dl>
      </section>

      <div className="flex flex-col gap-1 text-sm text-muted-foreground">
        <p className="m-0">
          {text.createdBy(authorName(item.created_by), formatDateTime(item.created_at))}
        </p>
        <p className="m-0">
          {text.updatedBy(authorName(item.updated_by), formatDateTime(item.updated_at))}
        </p>
      </div>

      <ItemHistory item={item} />
    </div>
  );
}
