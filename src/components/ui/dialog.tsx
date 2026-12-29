'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { ModalDialog } from './modal-dialog';

/**
 * A centred dialog: 480 px to confirm, 640 px for a form, 16 px radius. Below
 * the medium breakpoint it becomes a bottom sheet (DESIGN.md 9, 14).
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  size = 'confirm',
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** One sentence on the consequence. */
  description?: string;
  size?: 'confirm' | 'form';
  footer?: ReactNode;
  children?: ReactNode;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const scrolls = useRef<HTMLDivElement>(null);
  // A body too long for the screen scrolls, and a browser may open the dialog on what scrolls instead of on the
  // first field. It runs after the effect that shows the dialog.
  useEffect(() => {
    if (open && document.activeElement === scrolls.current) {
      scrolls.current
        ?.querySelector<HTMLElement>(
          'input:not([tabindex="-1"], :disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)',
        )
        ?.focus();
    }
  }, [open]);
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      className={cn(
        // The transparent border becomes the dialog's edge in forced colours, where shadows vanish.
        'w-full rounded-xl border border-transparent bg-surface shadow-lg',
        size === 'confirm' ? 'md:max-w-[480px]' : 'md:max-w-[640px]',
        'max-md:fixed max-md:inset-x-0 max-md:top-auto max-md:bottom-0 max-md:w-auto max-md:max-w-none max-md:rounded-b-none',
        'md:m-auto',
      )}
    >
      <div className="flex max-h-[calc(100dvh-4rem)] min-h-0 flex-col">
        <div ref={scrolls} className="overflow-y-auto p-6 pb-4">
          <h2 id={titleId} className="text-h2 font-semibold wrap-anywhere">
            {title}
          </h2>
          {description ? (
            <p id={descriptionId} className="mt-2 text-body wrap-anywhere text-ink-secondary">
              {description}
            </p>
          ) : null}
          {children ? <div className="mt-4">{children}</div> : null}
        </div>
        {footer ? <div className="flex flex-wrap justify-end gap-2 p-6 pt-2">{footer}</div> : null}
      </div>
    </ModalDialog>
  );
}
