import { type ComponentProps, useId } from "react";
import { Field, FieldDescription, FieldLabel } from "@/ui/primitives/field";
import { InputGroup, InputGroupInput } from "@/ui/primitives/input-group";

export function NetworkFormInput({
  label,
  description,
  error,
  ...props
}: ComponentProps<typeof InputGroupInput> & {
  label: string;
  description?: string | undefined;
  error?: string | undefined;
}) {
  const id = useId();
  const message = error ?? description;
  return (
    <Field className="gap-1.5">
      <FieldLabel htmlFor={id} className="px-1 text-xs text-muted-foreground">
        {label}
      </FieldLabel>
      <InputGroup>
        <InputGroupInput
          autoComplete="off"
          {...props}
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={message ? `${id}-help` : undefined}
        />
      </InputGroup>
      {message && (
        <FieldDescription
          id={`${id}-help`}
          aria-live="polite"
          className={`px-1 ${error ? "text-destructive-foreground" : ""}`}
        >
          {message}
        </FieldDescription>
      )}
    </Field>
  );
}
