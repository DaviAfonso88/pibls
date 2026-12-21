import { useId } from "react";
import { cn } from "~/shared/lib/utils";

export interface Choice<T extends string> {
  value: T;
  label: string;
  hint?: string;
  disabled?: boolean;
}

/**
 * Escolha única em cartões (confraternização, ADR-031): `radio` nativo dentro do `label`, então o cartão inteiro é a área
 * de toque e o teclado anda pelas setas como num grupo de rádios comum. O erro fica ligado ao grupo por
 * `aria-describedby`; `fieldKey` marca o grupo para o foco ir até ele quando a conferência falha.
 */
export function ChoiceCards<T extends string>({
  name,
  legend,
  value,
  onChange,
  options,
  error,
  columns = 2,
  fieldKey,
}: {
  name: string;
  legend: string;
  value: T | "";
  onChange: (value: T) => void;
  options: readonly Choice<T>[];
  error?: string;
  columns?: 1 | 2 | 3;
  fieldKey?: string;
}) {
  const id = useId();
  const errorId = `${id}-erro`;

  return (
    <fieldset
      className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0"
      aria-describedby={error ? errorId : undefined}
      aria-invalid={error ? true : undefined}
      data-party-field={fieldKey}
    >
      <legend className="mb-1 p-0 font-bold">{legend}</legend>
      <div
        className={cn(
          "grid gap-2.5",
          columns === 2 && "sm:grid-cols-2",
          columns === 3 && "sm:grid-cols-3",
        )}
      >
        {options.map((option) => {
          const checked = value === option.value;
          return (
            <label
              key={option.value}
              className={cn(
                "flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                checked
                  ? "border-primary bg-info shadow-[inset_0_0_0_1px_var(--color-primary)]"
                  : "border-border-strong bg-background hover:bg-muted",
                option.disabled && "cursor-not-allowed opacity-60 hover:bg-background",
              )}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                disabled={option.disabled}
                onChange={() => onChange(option.value)}
                className="mt-[3px] size-[18px] flex-none accent-primary outline-none"
              />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className={checked ? "font-bold" : "font-semibold"}>{option.label}</span>
                {option.hint ? (
                  <span className="text-[15px] text-muted-foreground">{option.hint}</span>
                ) : null}
              </span>
            </label>
          );
        })}
      </div>
      {error ? (
        <p id={errorId} className="m-0 text-[15px] font-semibold text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
