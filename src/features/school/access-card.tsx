'use client';

import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { DetailCard } from './details';
import type { ErrorWords } from './errors';
import { useSchoolToast } from './toast';
import { WriteFailed } from './write-failed';

/** What one kind of profile says of its access, in the person's language. */
export interface AccessWords {
  title: string;
  active: string;
  blocked: string;
  blockAction: string;
  unblockAction: string;
  blockTitle: string;
  blockMessage: string;
  unblockTitle: string;
  unblockMessage: string;
  blockDone: string;
  unblockDone: string;
}

/** Whether access to a record is blocked, with the button that blocks or restores it after asking. */
export function AccessCard({
  blocked,
  words,
  errors,
  change,
}: {
  blocked: boolean;
  words: AccessWords;
  errors: ErrorWords;
  /** Blocks for `true`, restores for `false`. */
  change: UseMutationResult<unknown, unknown, boolean>;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const attempt = useGuardedWrite();
  // What was asked, held so that the question keeps its words while the record behind it changes.
  const [asked, setAsked] = useState<boolean | null>(null);
  const block = asked ?? !blocked;
  return (
    <DetailCard title={words.title}>
      <div className="flex flex-col items-start gap-3">
        <p className="text-body">{blocked ? words.blocked : words.active}</p>
        {change.error ? <WriteFailed error={change.error} words={errors} /> : null}
        <Button
          variant="secondary"
          // The words are long in some languages: they wrap rather than pass the edge of a narrow card.
          className="h-auto min-h-10 py-2 whitespace-normal"
          onClick={() => {
            change.reset();
            setAsked(!blocked);
          }}
        >
          {blocked ? words.unblockAction : words.blockAction}
        </Button>
      </div>
      <ConfirmDialog
        open={asked !== null}
        tone={block ? 'danger' : 'primary'}
        title={block ? words.blockTitle : words.unblockTitle}
        consequence={block ? words.blockMessage : words.unblockMessage}
        confirmLabel={block ? words.blockAction : words.unblockAction}
        cancelLabel={t('cancel')}
        loading={change.isPending}
        onCancel={() => setAsked(null)}
        onConfirm={() =>
          attempt(
            // Refused or done, the question is over: a refusal is said on the card, over how things now are.
            (settled) =>
              change.mutate(block, {
                onSuccess: settled.onSuccess,
                onError: () => {
                  setAsked(null);
                  settled.onError();
                },
              }),
            () => {
              setAsked(null);
              toast(block ? words.blockDone : words.unblockDone);
            },
          )
        }
      />
    </DetailCard>
  );
}
