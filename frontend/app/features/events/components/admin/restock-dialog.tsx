import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleAlertIcon, PackagePlusIcon } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { isApiError } from "~/shared/http/errors";
import { cn } from "~/shared/lib/utils";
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
import { digitsOf, onlyDigits } from "../../party-admin";
import { partyAdminMessages } from "../../party-admin-messages";
import { adjustPartyStock, type StockOperation } from "../../party-stock-api";

const text = partyAdminMessages.restock;
const MAX_UNITS = 999;

const choiceClassName = cn(
  "flex min-h-12 cursor-pointer items-center gap-2.5 rounded-[10px] border border-border-strong px-3.5 font-semibold",
  "has-[:checked]:border-primary has-[:checked]:bg-info has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
);

/**
 * "Reabastecer" um item da confraternização (ADR-031), como no site da Juventude SALT: acrescentar unidades ao total ou
 * retirar as que ninguém escolheu (BR-106). Mostra o novo total e quanto fica livre antes de salvar; o servidor confere
 * de novo sob a trava do evento e grava a auditoria.
 */
export function RestockDialog({
  eventId,
  item,
}: {
  eventId: number;
  item: { id: number; name: string; quantity: number; used: number };
}) {
  const [open, setOpen] = useState(false);
  const [operation, setOperation] = useState<StockOperation>("ADD");
  const [units, setUnits] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const unitsInput = useRef<HTMLInputElement | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const queryClient = useQueryClient();

  const removing = operation === "REMOVE";
  const free = Math.max(0, item.quantity - item.used);
  const typed = Number(units.trim());
  const amount = /^\d{1,3}$/.test(units.trim()) && typed > 0 ? typed : 0;
  const tooMany = removing && amount > free;
  const total = tooMany ? item.quantity : item.quantity + (removing ? -amount : amount);

  const save = useMutation({
    mutationFn: () => adjustPartyStock(eventId, item.id, operation, amount),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "events"] });
      void queryClient.invalidateQueries({ queryKey: ["public", "events"] });
      toast.success(text.saved);
      close(false);
    },
    onError: (error) => {
      if (isApiError(error) && error.isValidation) {
        setFieldError(error.fieldErrors().units ?? error.message);
        return;
      }
      setRefusal(isApiError(error) ? error.message : messages.errors.generic);
    },
  });

  function close(next: boolean): void {
    if (save.isPending) return;
    setOpen(next);
    setOperation("ADD");
    setUnits("");
    setFieldError(null);
    setRefusal(null);
  }

  function submit(): void {
    setRefusal(null);
    if (amount < 1 || amount > MAX_UNITS) {
      setFieldError(text.unitsInvalid);
      unitsInput.current?.focus();
      return;
    }
    if (tooMany) {
      setFieldError(text.tooMany(free));
      unitsInput.current?.focus();
      return;
    }
    setFieldError(null);
    save.mutate();
  }

  return (
    <>
      <Button
        ref={trigger}
        type="button"
        variant="outline"
        className="min-h-11 gap-2 px-4 font-bold"
        aria-label={text.buttonLabel(item.name)}
        onClick={() => setOpen(true)}
      >
        <PackagePlusIcon aria-hidden="true" className="size-[18px]" />
        {text.button}
      </Button>
      <Dialog open={open} onOpenChange={close}>
        <DialogContent
          showCloseButton={false}
          initialFocus={unitsInput}
          finalFocus={trigger}
          className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain sm:max-w-md"
        >
          <form
            noValidate
            onSubmit={(submitEvent) => {
              submitEvent.preventDefault();
              submit();
            }}
            className="grid gap-4"
          >
            <DialogHeader>
              <DialogTitle className="text-xl leading-tight font-extrabold break-words">
                {text.title(item.name)}
              </DialogTitle>
              <DialogDescription className="text-base tabular-nums">
                {text.description(item.quantity, item.used)}
              </DialogDescription>
            </DialogHeader>

            <fieldset className="m-0 grid min-w-0 grid-cols-2 gap-2 border-0 p-0">
              <legend className="sr-only">{text.operation}</legend>
              {(["ADD", "REMOVE"] as const).map((value) => (
                <label key={value} className={choiceClassName}>
                  <input
                    type="radio"
                    name="restock-operation"
                    value={value}
                    className="size-5 accent-primary"
                    checked={operation === value}
                    disabled={save.isPending}
                    onChange={() => {
                      setOperation(value);
                      setFieldError(null);
                      setRefusal(null);
                    }}
                  />
                  {value === "ADD" ? text.add : text.remove}
                </label>
              ))}
            </fieldset>

            <div className="flex flex-col gap-1.5">
              <FormField
                id="restock-units"
                label={removing ? text.unitsRemove : text.unitsAdd}
                hint={removing ? (free > 0 ? text.canRemove(free) : text.allChosen) : undefined}
                error={fieldError ?? undefined}
              >
                {(control) => (
                  <Input
                    {...control}
                    ref={unitsInput}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    maxLength={digitsOf(MAX_UNITS)}
                    className="max-w-40"
                    value={units}
                    disabled={save.isPending}
                    onChange={(change) => {
                      setUnits(onlyDigits(change.target.value));
                      setFieldError(null);
                      setRefusal(null);
                    }}
                  />
                )}
              </FormField>
              <p aria-live="polite" className="m-0 text-[15px] text-muted-foreground tabular-nums">
                {tooMany ? (
                  <span className="text-destructive">{text.tooMany(free)}</span>
                ) : (
                  <>
                    {text.newTotal} <strong className="text-foreground">{total}</strong> ·{" "}
                    {total >= item.used
                      ? text.freeAfter(total - item.used)
                      : text.missingAfter(item.used - total)}
                  </>
                )}
              </p>
            </div>

            {refusal ? (
              <Alert
                variant="destructive"
                className="border-destructive/40 bg-destructive/5"
                role="alert"
              >
                <CircleAlertIcon aria-hidden="true" />
                {refusal}
              </Alert>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={save.isPending}
                onClick={() => close(false)}
              >
                {text.cancel}
              </Button>
              <Button type="submit" size="lg" disabled={save.isPending || tooMany}>
                {save.isPending ? <Spinner aria-hidden="true" data-icon="inline-start" /> : null}
                {save.isPending ? text.saving : removing ? text.remove : text.add}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
