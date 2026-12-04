import { useId, type ReactNode } from 'react';
import { cls } from '@/react/classnames';

export interface FormFieldRenderProps {
  readonly id: string;
  readonly labelId: string;
  readonly describedBy: string | undefined;
  readonly invalid: boolean;
  readonly valid: boolean;
  readonly required: boolean;
  readonly disabled: boolean;
  readonly placeholder: string | undefined;
}

export interface FormFieldProps {
  readonly label: string;
  readonly children: (props: FormFieldRenderProps) => ReactNode;
  readonly hint?: string;
  readonly error?: string;
  readonly valid?: boolean;
  readonly required?: boolean;
  readonly disabled?: boolean;
  readonly hideLabel?: boolean;
  readonly className?: string;
  readonly placeholder?: string;
  readonly id?: string;
}

/**
 * Presentational field primitive: label above, control in the middle, hint and
 * error beneath. It owns no form state and leaves validation to the caller.
 *
 * The caller renders the control through `children`, so every input, select or
 * textarea can share the same shape while keeping its own attributes. The
 * render props expose `required` and `disabled` because the primitive cannot
 * forward them to a control it does not render.
 */
export function FormField({
  label,
  children,
  hint,
  error,
  valid: validProp = false,
  required = false,
  disabled = false,
  hideLabel = false,
  className,
  placeholder,
  id: suppliedId,
}: FormFieldProps) {
  const generatedId = useId();
  const id = suppliedId || generatedId;
  const labelId = `${id}-label`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const invalid = error !== undefined;
  const valid = validProp && !invalid;
  const describedBy =
    [hint === undefined ? null : hintId, error === undefined ? null : errorId]
      .filter((value): value is string => value !== null)
      .join(' ') || undefined;
  const containerClass = [cls('emergency-field'), className]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={containerClass}>
      <label
        id={labelId}
        htmlFor={id}
        className={cls(
          'emergency-field__label',
          hideLabel && 'emergency-field__label--sr-only',
          required && 'emergency-field__label--required',
        )}
      >
        {label}
      </label>

      {children({
        id,
        labelId,
        describedBy,
        invalid,
        valid,
        required,
        disabled,
        placeholder,
      })}

      {hint === undefined ? null : (
        <p id={hintId} className={cls('emergency-field__hint')}>
          {hint}
        </p>
      )}

      {error === undefined ? null : (
        <p id={errorId} role="alert" className={cls('emergency-field__error')}>
          {error}
        </p>
      )}
    </div>
  );
}
