import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlertIcon } from "lucide-react";
import { useRef, useState, type RefObject } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { isApiError } from "~/shared/http/errors";
import { messages } from "~/shared/messages";
import { Alert } from "~/shared/ui/alert";
import { Button } from "~/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/shared/ui/dialog";
import { FormField } from "~/shared/ui/form-field";
import { Input } from "~/shared/ui/input";
import { Spinner } from "~/shared/ui/spinner";
import { Textarea } from "~/shared/ui/textarea";
import { inventoryItemKey, recordMovement, type InventoryItem } from "../api";
import { formatDelta, formatQuantity } from "../labels";
import { inventoryMessages } from "../messages";
import {
  movementSchema,
  toMovementInput,
  wholeNumber,
  type MovementFormData,
  type MovementFormValues,
  type MovementType,
} from "../schemas";

const { movement: text } = inventoryMessages;

/**
 * Entrada, saída ou ajuste de contagem (contracts/admin-screens.md §4). Cada abertura monta um formulário novo (quem
 * chama troca a `key`). A tela recusa o que já sabe que não vale; o servidor confere de novo com o saldo travado, e a
 * recusa dele aparece aqui dentro, com o saldo recarregado. Nada fica guardado no navegador.
 */
export function MovementDialog({
  item,
  type,
  open,
  onClose,
  returnFocus,
}: {
  item: InventoryItem;
  type: MovementType;
  open: boolean;
  onClose: () => void;
  /** O botão que abriu o diálogo: o foco volta para ele (WCAG 2.4.3). */
  returnFocus: RefObject<HTMLElement | null>;
}) {
  const queryClient = useQueryClient();
  const amountInput = useRef<HTMLInputElement | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors },
  } = useForm<MovementFormValues, unknown, MovementFormData>({
    // O saldo pode mudar com o diálogo aberto (outra pessoa lançou): o esquema usa o que a tela mostra agora
    resolver: zodResolver(movementSchema(type, item.quantity)),
    defaultValues: { amount: "", note: "" },
  });
  const amount = wholeNumber(useWatch({ control, name: "amount" }));
  const { ref: registerAmount, ...amountProps } = register("amount");

  const record = useMutation({
    mutationFn: (data: MovementFormData) => recordMovement(item.id, toMovementInput(type, data)),
    onSuccess: async ({ item: saved }) => {
      queryClient.setQueryData(inventoryItemKey(saved.id), saved);
      toast.success(text.done[type](formatQuantity(saved.quantity, saved.unit)));
      onClose();
      // O item, o histórico, a lista, as movimentações e o resumo mudaram juntos
      await queryClient.invalidateQueries({ queryKey: ["inventory"] });
    },
    onError: async (error) => {
      if (isApiError(error) && error.isValidation) {
        for (const detail of error.details) {
          setError(detail.field === "note" ? "note" : "amount", { message: detail.message });
        }
        return;
      }
      setRefusal(isApiError(error) ? error.message : messages.errors.generic);
      // 409: o saldo ou a situação do item não são mais os que a tela mostrava
      if (isApiError(error) && error.status === 409) {
        await queryClient.invalidateQueries({ queryKey: ["inventory"] });
      }
    },
  });

  const preview = (): string | null => {
    if (amount === null) return null;
    if (type === "AJUSTE") return text.difference(formatDelta(amount - item.quantity));
    if (type === "SAIDA" && amount <= item.quantity) {
      return text.balanceAfter(formatQuantity(item.quantity - amount, item.unit));
    }
    return null;
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !record.isPending) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        initialFocus={amountInput}
        finalFocus={returnFocus}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain sm:max-w-md"
      >
        <form
          noValidate
          onSubmit={handleSubmit((data) => {
            setRefusal(null);
            record.mutate(data);
          })}
          className="grid gap-4"
        >
          <DialogHeader>
            <DialogTitle className="text-xl leading-tight font-extrabold">
              {text.titles[type]}
            </DialogTitle>
            <DialogDescription className="text-base wrap-anywhere tabular-nums">
              {item.name}
              <span className="mt-1 block font-bold text-foreground">
                {text.currentBalance(formatQuantity(item.quantity, item.unit))}
              </span>
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-1">
            <FormField
              id="m-quantidade"
              label={type === "AJUSTE" ? text.countedQuantity : text.quantity}
              error={errors.amount?.message}
            >
              {(field) => (
                <Input
                  {...field}
                  {...amountProps}
                  ref={(element: HTMLInputElement | null) => {
                    registerAmount(element);
                    amountInput.current = element;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                />
              )}
            </FormField>
            <p role="status" className="m-0 font-semibold tabular-nums empty:hidden">
              {preview()}
            </p>
          </div>

          <FormField
            id="m-observacao"
            label={text.note}
            optionalLabel={type === "AJUSTE" ? undefined : messages.common.optional}
            hint={text.noteHint}
            error={errors.note?.message}
          >
            {(field) => (
              <Textarea
                {...field}
                {...register("note")}
                required={type === "AJUSTE"}
                maxLength={500}
                autoComplete="off"
                placeholder={text.notePlaceholder}
              />
            )}
          </FormField>

          {refusal ? (
            <Alert variant="destructive" className="border-destructive/40 bg-destructive/5">
              <CircleAlertIcon aria-hidden="true" />
              {refusal}
            </Alert>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={record.isPending}
              onClick={onClose}
            >
              {text.cancel}
            </Button>
            <Button type="submit" size="lg" disabled={record.isPending}>
              {record.isPending ? <Spinner aria-hidden="true" data-icon="inline-start" /> : null}
              {record.isPending ? text.submitting : text.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
