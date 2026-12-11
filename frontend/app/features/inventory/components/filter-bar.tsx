import { SlidersHorizontalIcon, XIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "~/shared/lib/utils";
import { Button } from "~/shared/ui/button";
import { NativeSelect, NativeSelectOption } from "~/shared/ui/native-select";
import { inventoryMessages } from "../messages";

const { filters: text } = inventoryMessages;

/** Um filtro de lista fixa, com o rótulo sempre visível. */
export function FilterSelect({
  id,
  name = id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  name?: string;
  label: string;
  value: string;
  options: readonly (readonly [value: string, label: string])[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <NativeSelect
        id={id}
        name={name}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full"
      >
        {options.map(([optionValue, optionLabel]) => (
          <NativeSelectOption key={optionValue} value={optionValue}>
            {optionLabel}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

/**
 * A faixa de filtros acima de uma tabela. A partir de `md` os campos ficam à vista; no celular, recolhem atrás do botão
 * "Filtros" (que diz quantos estão em uso), para a lista aparecer logo. "Limpar filtros" só existe com filtro em uso.
 */
export function FilterBar({
  children,
  fieldsClassName,
  search,
  footer,
  active,
  filtered,
  onClear,
  onSubmit,
}: {
  /** Os campos que recolhem no celular. */
  children: ReactNode;
  /** A grade dos campos. */
  fieldsClassName: string;
  /** O campo principal, sempre à vista. */
  search?: ReactNode;
  /** O que fica embaixo dos campos, sempre à vista. */
  footer?: ReactNode;
  /** Quantos dos campos que recolhem estão em uso. */
  active: number;
  /** Há algum filtro em uso, dos que recolhem ou não. */
  filtered: boolean;
  onClear: () => void;
  onSubmit?: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit?.();
      }}
      className="flex flex-col gap-3 border-b border-border px-4 py-4 md:px-5"
    >
      <div className={cn("grid grid-cols-1 items-start gap-3", fieldsClassName)}>
        {search}
        <Button
          type="button"
          variant="outline"
          aria-expanded={open}
          aria-controls="filtros"
          onClick={() => setOpen((current) => !current)}
          className="w-full font-semibold md:hidden"
        >
          <SlidersHorizontalIcon aria-hidden="true" className="size-[18px]" />
          {text.toggle}
          {active > 0 ? (
            <span className="rounded-full bg-info px-2 text-sm text-info-foreground">
              {text.active(active)}
            </span>
          ) : null}
        </Button>
        <div
          id="filtros"
          className={cn("grid grid-cols-1 gap-3 md:contents", open ? "" : "max-md:hidden")}
        >
          {children}
        </div>
      </div>
      {footer !== undefined || filtered ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {footer}
          {filtered ? (
            <Button type="button" variant="link" onClick={onClear} className="px-0 font-semibold">
              <XIcon aria-hidden="true" className="size-4" />
              {text.clear}
            </Button>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
