import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlertIcon } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { isApiError } from "~/shared/http/errors";
import { applyApiErrors } from "~/shared/http/forms";
import { useUnsavedWarning } from "~/shared/lib/use-unsaved-warning";
import { messages } from "~/shared/messages";
import { Alert } from "~/shared/ui/alert";
import { Button } from "~/shared/ui/button";
import { buttonClassName } from "~/shared/ui/button-variants";
import { ConfirmDialog } from "~/shared/ui/confirm-dialog";
import { FieldError } from "~/shared/ui/field";
import { FormField } from "~/shared/ui/form-field";
import { Input } from "~/shared/ui/input";
import { LoadingBlock } from "~/shared/ui/loading-block";
import { NativeSelect, NativeSelectOption } from "~/shared/ui/native-select";
import { Spinner } from "~/shared/ui/spinner";
import { Textarea } from "~/shared/ui/textarea";
import {
  NO_FILTERS,
  createInventoryItem,
  inventoryHistoryKey,
  inventoryItemKey,
  inventorySummaryKey,
  inventoryItemQuery,
  inventoryItemsQuery,
  inventoryListPath,
  updateInventoryItem,
  type InventoryItem,
} from "../api";
import {
  CONSERVATION_STATES,
  INVENTORY_CATEGORIES,
  INVENTORY_ITEM_KINDS,
  INVENTORY_UNITS,
  categoryLabels,
  conservationLabels,
  formatQuantity,
  itemKindLabels,
  unitLabels,
} from "../labels";
import { inventoryMessages } from "../messages";
import {
  ITEM_FIELDS,
  itemSchema,
  toFormValues,
  toItemInput,
  type ItemFormData,
  type ItemFormValues,
} from "../schemas";
import { panelClass } from "../table-style";
import { BackLink } from "./inventory-header";
import { ItemLoadError, ItemNotFound } from "./item-load";

const { form: text } = inventoryMessages;

/** Um grupo de campos do formulário: o assunto à esquerda (em cima, no celular) e os campos à direita. */
function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-1 gap-x-8 gap-y-4 border-b border-border px-4 py-5 md:grid-cols-[10rem_1fr] md:px-5">
      <h2 className="m-0 text-lg font-extrabold">{title}</h2>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </section>
  );
}

/**
 * Cadastro e edição de um item (contracts/admin-screens.md §2). A edição não tem campo de quantidade (BR-091) e manda a
 * versão que a pessoa leu: se outra pessoa salvou antes, o digitado fica na tela até ela confirmar que quer recarregar
 * (BR-097). Nada fica guardado no navegador.
 */
export function ItemForm({ item }: { item: InventoryItem | null }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // A versão e os valores de partida são os de quando o formulário abriu, mesmo que a consulta se atualize depois
  const [base, setBase] = useState(item);
  const mode = item === null ? "create" : "edit";
  const resolver = useMemo(() => zodResolver(itemSchema(mode)), [mode]);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setFocus,
    control,
    formState: { errors, isDirty },
  } = useForm<ItemFormValues, unknown, ItemFormData>({
    resolver,
    defaultValues: toFormValues(item),
    // O React Hook Form focaria na ordem de registro (o tipo vem antes do nome): o foco é decidido no envio
    shouldFocusError: false,
  });
  useUnsavedWarning(isDirty);

  const [kind, unit] = useWatch({ control, name: ["kind", "unit"] });
  const locations = useQuery(inventoryItemsQuery(NO_FILTERS)).data?.meta.locations ?? [];

  const [problem, setProblem] = useState<string | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const [confirmReload, setConfirmReload] = useState(false);
  const [inactiveName, setInactiveName] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (data: ItemFormData) =>
      base === null
        ? createInventoryItem({
            ...toItemInput(data),
            initial_quantity: Number(data.initial_quantity),
          })
        : updateInventoryItem(base.id, { ...toItemInput(data), version: base.version }),
    onSuccess: async (saved) => {
      queryClient.setQueryData(inventoryItemKey(saved.id), saved);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["inventory", "items"] }),
        queryClient.invalidateQueries({ queryKey: inventoryHistoryKey(saved.id) }),
        queryClient.invalidateQueries({ queryKey: inventorySummaryKey }),
      ]);
      toast.success(base === null ? text.created : text.updated);
      await navigate(`/admin/almoxarifado/${saved.id}`);
    },
    onError: (error, data) => {
      if (isApiError(error) && error.code === "EDIT_CONFLICT") {
        setConflict(error.message);
        return;
      }
      if (isApiError(error) && error.code === "DUPLICATE_ITEM_NAME") {
        setError("name", { type: error.code, message: error.message }, { shouldFocus: true });
        if (error.details.some((detail) => detail.code === "ITEM_INACTIVE")) {
          setInactiveName(data.name);
        }
        return;
      }
      setProblem(applyApiErrors(error, setError, ITEM_FIELDS).general);
    },
  });

  async function reload(): Promise<void> {
    if (base === null) return;
    try {
      const fresh = await queryClient.fetchQuery({ ...inventoryItemQuery(base.id), staleTime: 0 });
      setBase(fresh);
      reset(toFormValues(fresh));
      setConflict(null);
    } catch (error) {
      toast.error(isApiError(error) ? error.message : messages.errors.generic);
      throw error;
    }
  }

  const title = base === null ? text.newTitle : text.editTitle(base.name);
  const cancelPath = base === null ? "/admin/almoxarifado" : `/admin/almoxarifado/${base.id}`;
  const optional = messages.common.optional;
  const unitChanged = base !== null && unit !== base.unit;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      <title>{`${title} — Painel PIBLS`}</title>
      <header className="flex flex-col gap-1">
        <BackLink to={cancelPath}>
          {base === null ? inventoryMessages.detail.backToList : text.backToItem}
        </BackLink>
        <h1 className="m-0 text-[28px] leading-tight font-extrabold tracking-tight break-words">
          {title}
        </h1>
      </header>

      <form
        noValidate
        aria-label={title}
        onSubmit={handleSubmit(
          (data) => {
            setProblem(null);
            setInactiveName(null);
            save.mutate(data);
          },
          (invalid) => {
            // `ITEM_FIELDS` está na ordem em que os campos aparecem na tela
            const first = ITEM_FIELDS.find((field) => invalid[field] !== undefined);
            if (first !== undefined) setFocus(first);
          },
        )}
        className={panelClass}
      >
        <FormSection title={text.identification}>
          <div className="flex flex-col gap-1">
            <FormField id="i-nome" label={text.name} error={errors.name?.message}>
              {(field) => (
                <Input
                  {...field}
                  type="text"
                  maxLength={120}
                  autoComplete="off"
                  {...register("name")}
                />
              )}
            </FormField>
            {inactiveName !== null && errors.name ? (
              <Link
                to={inventoryListPath({ search: inactiveName, status: "inativos" })}
                className="inline-flex min-h-11 items-center self-start font-bold"
              >
                {text.seeInactive}
              </Link>
            ) : null}
          </div>

          <FormField id="i-categoria" label={text.category} error={errors.category?.message}>
            {(field) => (
              <NativeSelect {...field} className="w-full" {...register("category")}>
                <NativeSelectOption value="">{text.choose}</NativeSelectOption>
                {INVENTORY_CATEGORIES.map((value) => (
                  <NativeSelectOption key={value} value={value}>
                    {categoryLabels[value]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          </FormField>

          <fieldset
            className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0"
            aria-describedby={errors.kind ? "i-tipo-error" : undefined}
          >
            <legend className="mb-2 font-bold">{text.kind}</legend>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              {INVENTORY_ITEM_KINDS.map((value) => (
                <label
                  key={value}
                  className="flex min-h-12 flex-1 cursor-pointer items-center gap-2.5 rounded-[10px] border border-border-strong px-3.5 has-[:checked]:border-primary has-[:checked]:bg-info has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"
                >
                  <input
                    type="radio"
                    value={value}
                    className="size-5 accent-primary"
                    {...register("kind")}
                  />
                  {itemKindLabels[value]}
                </label>
              ))}
            </div>
            {errors.kind ? <FieldError id="i-tipo-error">{errors.kind.message}</FieldError> : null}
          </fieldset>
        </FormSection>

        <FormSection title={text.stock}>
          <FormField id="i-unidade" label={text.unit} error={errors.unit?.message}>
            {(field) => (
              <div className="flex flex-col gap-1">
                <NativeSelect
                  {...field}
                  className="w-full"
                  aria-describedby={
                    [field["aria-describedby"], unitChanged ? "i-unidade-aviso" : null]
                      .filter(Boolean)
                      .join(" ") || undefined
                  }
                  {...register("unit")}
                >
                  <NativeSelectOption value="">{text.choose}</NativeSelectOption>
                  {INVENTORY_UNITS.map((value) => (
                    <NativeSelectOption key={value} value={value}>
                      {unitLabels[value]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <p
                  id="i-unidade-aviso"
                  role="status"
                  className="m-0 text-sm font-semibold text-warning-foreground empty:hidden"
                >
                  {unitChanged ? text.unitChangeWarning : null}
                </p>
              </div>
            )}
          </FormField>

          {base === null ? null : (
            <p className="m-0 rounded-[10px] bg-muted px-3.5 py-3 font-semibold tabular-nums">
              {text.currentQuantity(formatQuantity((item ?? base).quantity, (item ?? base).unit))}
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {base === null ? (
              <FormField
                id="i-quantidade"
                label={text.initialQuantity}
                hint={text.initialQuantityHint}
                error={errors.initial_quantity?.message}
              >
                {(field) => (
                  <Input
                    {...field}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    {...register("initial_quantity")}
                  />
                )}
              </FormField>
            ) : null}
            <FormField
              id="i-minimo"
              label={text.minimumQuantity}
              optionalLabel={optional}
              hint={text.minimumQuantityHint}
              error={errors.minimum_quantity?.message}
            >
              {(field) => (
                <Input
                  {...field}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  {...register("minimum_quantity")}
                />
              )}
            </FormField>
          </div>
        </FormSection>

        <FormSection title={text.more}>
          <FormField
            id="i-local"
            label={text.location}
            optionalLabel={optional}
            error={errors.location?.message}
          >
            {(field) => (
              <>
                <Input
                  {...field}
                  type="text"
                  maxLength={120}
                  list="i-locais"
                  autoComplete="off"
                  placeholder={text.locationPlaceholder}
                  {...register("location")}
                />
                <datalist id="i-locais">
                  {locations.map((location) => (
                    <option key={location} value={location} />
                  ))}
                </datalist>
              </>
            )}
          </FormField>

          {kind === "PATRIMONIO" ? (
            <FormField
              id="i-conservacao"
              label={text.conservation}
              optionalLabel={optional}
              error={errors.conservation_state?.message}
            >
              {(field) => (
                <NativeSelect {...field} className="w-full" {...register("conservation_state")}>
                  <NativeSelectOption value="">{text.choose}</NativeSelectOption>
                  {CONSERVATION_STATES.map((value) => (
                    <NativeSelectOption key={value} value={value}>
                      {conservationLabels[value]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              )}
            </FormField>
          ) : null}

          <FormField
            id="i-obs"
            label={text.notes}
            optionalLabel={optional}
            error={errors.notes?.message}
          >
            {(field) => <Textarea {...field} maxLength={1000} {...register("notes")} />}
          </FormField>
        </FormSection>

        <div className="flex flex-col gap-4 px-4 py-5 md:px-5">
          {conflict ? (
            <Alert variant="warning" className="flex flex-col items-start gap-3">
              <p className="m-0">{conflict}</p>
              <Button type="button" variant="outline" onClick={() => setConfirmReload(true)}>
                {text.reload}
              </Button>
            </Alert>
          ) : null}
          {problem ? (
            <Alert variant="destructive" className="border-destructive/40 bg-destructive/5">
              <CircleAlertIcon aria-hidden="true" />
              {problem}
            </Alert>
          ) : null}

          <div className="flex flex-wrap items-center gap-2.5">
            <Button type="submit" size="lg" disabled={save.isPending}>
              {save.isPending ? <Spinner aria-hidden="true" data-icon="inline-start" /> : null}
              {save.isPending ? text.saving : text.save}
            </Button>
            <Link to={cancelPath} className={buttonClassName({ variant: "outline", size: "lg" })}>
              {text.cancel}
            </Link>
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={confirmReload}
        onOpenChange={setConfirmReload}
        title={text.reloadTitle}
        description={text.reloadBody}
        confirmLabel={text.reload}
        onConfirm={reload}
      />
    </div>
  );
}

/** A edição: carrega a versão atual do item antes de abrir o formulário. */
export function ItemEdit({ id }: { id: number }) {
  const query = useQuery({ ...inventoryItemQuery(id), refetchOnMount: "always" });

  if (query.data && query.isFetchedAfterMount) return <ItemForm item={query.data} />;
  if (isApiError(query.error) && query.error.status === 404) return <ItemNotFound />;
  if (query.isError) {
    return <ItemLoadError onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  }
  return <LoadingBlock count={4} className="mx-auto max-w-4xl" />;
}
