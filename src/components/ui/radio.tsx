import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

/** One choice of a set, inside a fieldset whose legend asks the question. Sized as a checkbox is (DESIGN.md 16). */
export function Radio({
  label,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: ReactNode }) {
  const id = useId();
  return (
    <div className="flex min-h-10 items-start gap-3 py-2">
      <input
        id={id}
        type="radio"
        className="mt-0.5 size-5 shrink-0 cursor-pointer accent-primary"
        {...rest}
      />
      <label htmlFor={id} className="min-w-0 cursor-pointer text-body text-ink">
        {label}
      </label>
    </div>
  );
}
