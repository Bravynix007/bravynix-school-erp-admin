'use client';

import type { UseMutationResult } from '@tanstack/react-query';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { DeactivateDialog } from './deactivate-dialog';
import type { ErrorWords } from './errors';
import { useSchoolToast } from './toast';

/** A button that deletes the record of a page after a question, and leads back to its list. */
export function DeleteButton({
  label,
  title,
  consequence,
  confirmLabel,
  remove,
  words,
  done,
  back,
}: {
  label: string;
  title: string;
  consequence: string;
  confirmLabel: string;
  remove: UseMutationResult<unknown, Error, void>;
  words: ErrorWords;
  /** Said once it is deleted. */
  done: string;
  back: Route;
}) {
  const router = useRouter();
  const toast = useSchoolToast();
  const oneAtATime = useOneAtATime();
  const [asked, setAsked] = useState(false);
  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          remove.reset();
          setAsked(true);
        }}
      >
        {label}
      </Button>
      <DeactivateDialog
        open={asked}
        title={title}
        consequence={consequence}
        confirmLabel={confirmLabel}
        pending={remove.isPending}
        error={remove.error}
        words={words}
        // Held once it has gone through: the page is on its way out.
        onConfirm={() =>
          oneAtATime((release) =>
            remove.mutate(undefined, {
              onSuccess: () => {
                toast(done);
                router.replace(back);
              },
              onError: release,
            }),
          )
        }
        onCancel={() => setAsked(false)}
      />
    </>
  );
}
