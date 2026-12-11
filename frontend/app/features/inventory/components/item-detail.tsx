import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownToLineIcon,
  ArrowUpFromLineIcon,
  ClipboardCheckIcon,
  PencilIcon,
  type LucideIcon,
} from "lucide-react";
import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { formatDateTime } from "~/shared/format";
import { isApiError } from "~/shared/http/errors";
import { cn } from "~/shared/lib/utils";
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
import { panelClass } from "../table-style";
import { BackLink } from "./inventory-header";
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
        variant="ghost"
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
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

const MOVEMENT_ACTIONS: readonly { type: MovementType; label: string; icon: LucideIcon }[] = [
  { type: "ENTRADA", label: text.entry, icon: ArrowDownToLineIcon },
  { type: "SAIDA", label: text.exit, icon: ArrowUpFromLineIcon },
  { type: "AJUSTE", label: text.adjustment, icon: ClipboardCheckIcon },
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
    <div className="flex flex-col gap-2 max-sm:w-full">
      <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
        {MOVEMENT_ACTIONS.map(({ type, label, icon: Icon }) => (
          <Button
            key={type}
            type="button"
            size="lg"
            variant={type === "AJUSTE" ? "outline" : "default"}
            className={type === "AJUSTE" ? "max-sm:col-span-full" : undefined}
            disabled={!item.is_active}
            aria-describedby={item.is_active ? undefined : "i-movimentar-inativo"}
            onClick={(event) => {
              origin.current = event.currentTarget;
              setDialog((current) => ({ type, session: current.session + 1, open: true }));
            }}
          >
            <Icon aria-hidden="true" className="size-[18px]" />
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

function Fact({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", wide && "col-span-full")}>
      <dt className="text-sm font-semibold text-muted-foreground">{label}</dt>
      <dd className="m-0 wrap-anywhere whitespace-pre-line">{value}</dd>
    </div>
  );
}

/**
 * O item aberto (contracts/admin-screens.md §3): o saldo em destaque com as ações que o mudam, a ficha, quem cadastrou e
 * alterou, e o histórico em tabela. `canWrite` só decide o que a tela oferece; a API recusa de qualquer jeito (BR-076).
 */
export function ItemDetail({ id, canWrite }: { id: number; canWrite: boolean }) {
  const query = useQuery(inventoryItemQuery(id));
  const item = query.data;

  if (item === undefined) {
    if (isApiError(query.error) && query.error.status === 404) return <ItemNotFound />;
    if (query.isError) {
      return <ItemLoadError onRetry={() => void query.refetch()} retrying={query.isFetching} />;
    }
    return <LoadingBlock count={4} className="mx-auto max-w-6xl" />;
  }

  const empty = inventoryMessages.notAvailableName;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <title>{`${item.name} — Painel PIBLS`}</title>
      <header className="flex flex-col gap-1">
        <BackLink to="/admin/almoxarifado">{text.backToList}</BackLink>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
            <h1 className="m-0 text-[28px] leading-tight font-extrabold tracking-tight wrap-anywhere">
              {item.name}
            </h1>
            {item.needs_restock ? <RestockBadge /> : null}
            {item.is_active ? null : <StatusBadge>{badges.inactive}</StatusBadge>}
          </div>
          {canWrite ? (
            <div className="flex flex-wrap gap-2">
              <Link
                to={`/admin/almoxarifado/${item.id}/editar`}
                className={buttonClassName({ variant: "outline" })}
              >
                <PencilIcon aria-hidden="true" className="size-4" />
                {text.edit}
              </Link>
              <ActivationAction item={item} />
              <DeleteAction item={item} />
            </div>
          ) : null}
        </div>
      </header>

      <section aria-labelledby="i-saldo" className={panelClass}>
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 py-5 md:px-5">
          <div className="flex flex-col gap-0.5">
            <h2 id="i-saldo" className="m-0 text-[15px] font-semibold text-muted-foreground">
              {text.quantity}
            </h2>
            <p className="m-0 text-[34px] leading-tight font-extrabold tabular-nums">
              {formatQuantity(item.quantity, item.unit)}
            </p>
          </div>
          {canWrite ? <MovementActions item={item} /> : null}
        </div>
        <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-border px-4 py-4 md:grid-cols-4 md:px-5">
          <Fact label={text.category} value={categoryLabels[item.category]} />
          <Fact label={text.kind} value={itemKindLabels[item.kind]} />
          <Fact label={text.location} value={item.location ?? empty} />
          <Fact
            label={text.minimum}
            value={
              item.minimum_quantity == null
                ? empty
                : formatQuantity(item.minimum_quantity, item.unit)
            }
          />
          {item.kind === "PATRIMONIO" ? (
            <Fact
              label={text.conservation}
              value={item.conservation_state ? conservationLabels[item.conservation_state] : empty}
            />
          ) : null}
          {item.notes ? <Fact label={text.notes} value={item.notes} wide /> : null}
        </dl>
        <div className="flex flex-wrap gap-x-6 gap-y-1 border-t border-border bg-muted/60 px-4 py-3 text-sm text-muted-foreground md:px-5">
          <p className="m-0">
            {text.createdBy(authorName(item.created_by), formatDateTime(item.created_at))}
          </p>
          <p className="m-0">
            {text.updatedBy(authorName(item.updated_by), formatDateTime(item.updated_at))}
          </p>
        </div>
      </section>

      <ItemHistory item={item} />
    </div>
  );
}
