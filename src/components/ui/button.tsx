import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Spinner } from './spinner';

type Variant = 'primary' | 'secondary' | 'tertiary' | 'danger';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'md' | 'sm';
  loading?: boolean;
  icon?: ReactNode;
  /** Lets long words run onto another line, the button growing with them: for one on a narrow card. */
  wrap?: boolean;
}

const variants: Record<Variant, string> = {
  // The transparent border keeps the button's shape in forced colours, where backgrounds are dropped.
  primary:
    'border border-transparent bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-hover active:shadow-[inset_0_1px_0_rgba(0,0,0,0.2)]',
  secondary: 'bg-surface text-ink border border-line hover:border-line-strong hover:bg-sunken',
  tertiary: 'bg-transparent text-primary hover:underline px-0',
  danger: 'border border-transparent bg-danger text-on-primary hover:brightness-95',
};

/** The look of a button, for a link that navigates and must look like one (DESIGN.md 12). */
export function buttonClasses(variant: Variant = 'primary', size: 'md' | 'sm' = 'md', wrap = false): string {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-md text-label font-medium transition-colors',
    wrap ? 'py-2 text-center' : 'whitespace-nowrap',
    size === 'md' ? [wrap ? 'min-h-10' : 'h-10', 'px-4'] : [wrap ? 'min-h-9' : 'h-9', 'px-3'],
    variants[variant],
    'disabled:cursor-not-allowed disabled:border-transparent disabled:bg-sunken disabled:text-disabled',
    'aria-disabled:cursor-not-allowed aria-disabled:border-transparent aria-disabled:bg-sunken aria-disabled:text-disabled',
  );
}

/** Buttons per DESIGN.md 12. One primary per view; danger only in a confirm dialog or the deletion sheet (19). */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    icon,
    wrap = false,
    className,
    children,
    disabled,
    onClick,
    ...rest
  },
  ref,
) {
  // A busy or soft-disabled button stays in the tab order (aria-disabled), so focus is not thrown to the page
  // when it becomes unavailable (WCAG 2.4.3); its clicks are ignored. `disabled` removes it from the order.
  const inert = loading || rest['aria-disabled'] === true || rest['aria-disabled'] === 'true';
  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled}
      aria-busy={loading || undefined}
      // A busy submit button must not submit again: cancel the click's default action too.
      onClick={inert ? (event) => event.preventDefault() : onClick}
      className={cn(buttonClasses(variant, size, wrap), className)}
      {...rest}
      aria-disabled={inert || undefined}
    >
      {loading ? <Spinner size={16} /> : icon}
      {children}
    </button>
  );
});
