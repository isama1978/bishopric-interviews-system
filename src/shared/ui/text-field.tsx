import type { InputHTMLAttributes } from "react";
import { cx } from "./classes";

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "name"> {
  name: string;
  label: string;
  /** Texto de ayuda debajo del campo. */
  hint?: string;
  error?: string | null;
}

/** Campo con su etiqueta, ayuda y error, conectados para los lectores de pantalla. */
export function TextField({ name, label, hint, error, className, ...rest }: TextFieldProps) {
  const hintId = hint ? `${name}-hint` : undefined;
  const errorId = error ? `${name}-error` : undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={name} className="block text-sm font-semibold text-strong">
        {label}
      </label>
      <input
        {...rest}
        id={name}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
        className={cx(
          "block min-h-11 w-full rounded-lg border bg-surface px-3 py-2 text-base text-strong placeholder:text-muted",
          error ? "border-danger" : "border-border",
          className,
        )}
      />
      {hint && (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
