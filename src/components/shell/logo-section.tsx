'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { EntityAvatar } from '@/components/ui/entity-avatar';
import { FileButton } from '@/components/ui/file-button';
import { cn } from '@/lib/cn';
import { IMAGE_TYPES } from '@/lib/files/upload-file';

/** What the person who may change a logo can do with it, and what is going on. */
export interface LogoEditing {
  inputLabel: string;
  /** "Add" while there is none, "Change" once there is. */
  chooseLabel: string;
  removeLabel: string;
  pending: 'upload' | 'remove' | null;
  onFile: (file: File) => void;
  onRemove: () => void;
}

/** A school's logo on its own page: the picture, a sentence about it and, for who may, the buttons to change it. */
export function LogoSection({
  name,
  imageUrl,
  heading,
  hideHeading = false,
  note,
  editing,
  error,
}: {
  /** Whose logo: its initials stand in while there is no picture. */
  name: string;
  imageUrl: string | null;
  heading: string;
  /** Keeps the heading for assistive technology only, where the page's own title says it already. */
  hideHeading?: boolean;
  note: ReactNode;
  /** Absent where the logo cannot be changed. */
  editing?: LogoEditing;
  /** The last change that failed. */
  error?: ReactNode;
}) {
  const headingId = useId();
  const choose = useRef<HTMLButtonElement>(null);
  const removing = useRef(false);
  useEffect(() => {
    // The Remove button leaves with the picture, which would drop the keyboard to the top of the page.
    if (imageUrl === null && removing.current && document.activeElement === document.body) {
      removing.current = false;
      choose.current?.focus();
    }
  }, [imageUrl]);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className={cn('text-h3 font-semibold', hideHeading && 'sr-only')}>
        {heading}
      </h2>
      <div className="flex flex-wrap items-center gap-4">
        <EntityAvatar name={name} imageUrl={imageUrl} shape="square" size="lg" decorative />
        <p className="min-w-0 grow basis-48 text-caption text-ink-secondary">{note}</p>
        {editing ? (
          <div className="flex flex-wrap items-center gap-2">
            <FileButton
              ref={choose}
              accept={IMAGE_TYPES}
              inputLabel={editing.inputLabel}
              onFile={editing.onFile}
              variant="secondary"
              size="sm"
              loading={editing.pending === 'upload'}
              aria-disabled={editing.pending !== null || undefined}
            >
              {editing.chooseLabel}
            </FileButton>
            {imageUrl !== null ? (
              <Button
                variant="tertiary"
                size="sm"
                loading={editing.pending === 'remove'}
                aria-disabled={editing.pending !== null || undefined}
                onClick={() => {
                  removing.current = true;
                  editing.onRemove();
                }}
              >
                {editing.removeLabel}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      {error}
    </section>
  );
}
