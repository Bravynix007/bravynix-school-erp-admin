import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Field, fieldBox, joinIds } from './field';

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  label: string;
  error?: string;
  hint?: string;
  /** Shows "Required" after the label, not a red star alone (DESIGN.md 12). */
  requiredMark?: boolean;
  hideLabel?: boolean;
  prefix?: ReactNode;
  /** Said at the end of the box, such as what a mark is out of. */
  suffix?: ReactNode;
  /** Extra classes for the input element itself, e.g. `text-right tabular`. */
  inputClassName?: string;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  {
    label,
    error,
    hint,
    requiredMark,
    hideLabel,
    prefix,
    suffix,
    id,
    className,
    inputClassName,
    'aria-describedby': extraDescription,
    ...rest
  },
  ref,
) {
  return (
    <Field
      label={label}
      error={error}
      hint={hint}
      requiredMark={requiredMark}
      hideLabel={hideLabel}
      id={id}
      className={className}
    >
      {(control) => (
        <div
          className={cn(
            'flex h-10 items-center gap-2 px-3',
            fieldBox(error),
            // What cannot be typed in looks like it.
            'has-[input:disabled]:bg-sunken has-[input[readonly]]:bg-sunken',
          )}
        >
          {prefix ? <span className="text-ink-secondary">{prefix}</span> : null}
          <input
            ref={ref}
            id={control.id}
            aria-invalid={control.invalid}
            aria-required={control.required}
            aria-describedby={joinIds(control.describedBy, extraDescription)}
            className={cn(
              'h-full w-full bg-transparent text-body text-ink outline-none placeholder:text-ink-tertiary disabled:cursor-not-allowed disabled:text-ink-secondary [&[readonly]]:text-ink-secondary',
              inputClassName,
            )}
            {...rest}
          />
          {suffix ? <span className="shrink-0 whitespace-nowrap text-ink-secondary">{suffix}</span> : null}
        </div>
      )}
    </Field>
  );
});
