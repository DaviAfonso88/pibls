import { Controller, type UseFormReturn } from "react-hook-form";
import { Checkbox } from "~/shared/ui/checkbox";
import { Field, FieldContent, FieldError, FieldLabel } from "~/shared/ui/field";
import { FormField } from "~/shared/ui/form-field";
import { Input } from "~/shared/ui/input";
import { PhoneInput } from "~/shared/ui/phone-input";
import { publicEventMessages as text } from "../../public-messages";
import type { RegistrationValues } from "../../registration-schema";

/**
 * O responsável legal, nos eventos com menores (BR-023): nome, telefone e a autorização. Serve ao formulário padrão e ao
 * da confraternização, que guardam os campos fixos com os mesmos nomes.
 */
export function GuardianFields({ form }: { form: UseFormReturn<RegistrationValues> }) {
  const {
    register,
    control,
    formState: { errors },
  } = form;

  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-3.5 rounded-[14px] border border-info-border bg-info p-4">
      <legend className="px-1.5 font-extrabold text-info-foreground">{text.guardianLegend}</legend>
      <FormField id="guardian_name" label={text.guardianName} error={errors.guardian_name?.message}>
        {(control) => <Input {...control} {...register("guardian_name")} />}
      </FormField>
      <FormField
        id="guardian_phone"
        label={text.guardianPhone}
        error={errors.guardian_phone?.message}
      >
        {(control) => (
          <PhoneInput {...control} autoComplete="off" {...register("guardian_phone")} />
        )}
      </FormField>
      <Controller
        control={control}
        name="guardian_consent"
        render={({ field }) => (
          <Field orientation="horizontal" data-invalid={errors.guardian_consent ? true : undefined}>
            <Checkbox
              id="guardian_consent"
              name={field.name}
              checked={field.value}
              onCheckedChange={field.onChange}
              aria-invalid={errors.guardian_consent ? true : undefined}
              aria-describedby={errors.guardian_consent ? "guardian_consent-error" : undefined}
            />
            <FieldContent>
              <FieldLabel htmlFor="guardian_consent" className="font-normal">
                {text.guardianConsent}
              </FieldLabel>
              {errors.guardian_consent?.message ? (
                <FieldError id="guardian_consent-error">
                  {errors.guardian_consent.message}
                </FieldError>
              ) : null}
            </FieldContent>
          </Field>
        )}
      />
    </fieldset>
  );
}
