import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { buttonClasses } from './button';

/** A link that looks like a button: for "go to another page", where a real button would hide the destination. */
export function LinkButton({
  href,
  variant = 'primary',
  size = 'md',
  icon,
  className,
  'aria-describedby': describedBy,
  children,
}: {
  href: Route;
  variant?: 'primary' | 'secondary' | 'tertiary';
  size?: 'md' | 'sm';
  icon?: ReactNode;
  className?: string;
  /** Tells one link apart from the same one of another row. */
  'aria-describedby'?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} aria-describedby={describedBy} className={cn(buttonClasses(variant, size), className)}>
      {icon}
      {children}
    </Link>
  );
}
