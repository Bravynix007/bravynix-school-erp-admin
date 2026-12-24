'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { WriteError } from '@/components/shell/write-error';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { useIdempotencyKey } from '@/lib/api/idempotency';
import { formatCount } from '@/lib/format/count';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import {
  AUDIENCES,
  BODY_MAX,
  emptyMessageForm,
  messageBody,
  messageFormErrors,
  TITLE_MAX,
  type MessageForm,
} from './message-form';
import type { SentMessage } from './types';
import { useSendMessage } from './use-messages';

const SEND_ERROR_COPY: Record<string, string> = {
  NETWORK_ERROR: "Can't reach the server. Press Send again once you are connected: nobody is told twice.",
  INTERNAL_ERROR: 'Something went wrong while sending. Press Send again: nobody is told twice.',
  IDEMPOTENCY_IN_PROGRESS: 'Your last try is still being sent. Wait a moment, then press Send again.',
  IDEMPOTENCY_KEY_REUSED:
    'An earlier try of this message may have gone out. Close this and check the list before sending again.',
};

const AUDIENCE_OPTIONS = Object.entries(AUDIENCES).map(([value, { option }]) => ({ value, label: option }));

/** Scrolls the dialog to what has just appeared. */
const reveal = (node: HTMLElement | null) => node?.scrollIntoView({ block: 'nearest' });

/**
 * PLT-55: a message to every school. It cannot be taken back, so writing it and sending it are two steps: the form,
 * then a confirmation that shows what goes to whom. Mounted only while open; one Idempotency-Key belongs to it.
 */
export function MessageComposer({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState<MessageForm>(emptyMessageForm);
  const [errors, setErrors] = useState<ReturnType<typeof messageFormErrors>>({});
  const [reviewing, setReviewing] = useState(false);
  const send = useSendMessage();
  const keyForSend = useIdempotencyKey(send.error);
  const attempt = useGuardedWrite();

  const change = (next: Partial<MessageForm>) => {
    setErrors({});
    setForm((current) => ({ ...current, ...next }));
  };

  if (!reviewing) {
    return (
      <FormDialog
        title="New message"
        description="It reaches people of every active school as a phone notification and stays in the app. Nobody can reply."
        submitLabel="Review"
        write={{ pending: false, error: null }}
        onClose={onClose}
        onSubmit={() => {
          const found = messageFormErrors(form);
          setErrors(found);
          if (Object.keys(found).length === 0) setReviewing(true);
        }}
      >
        <Select
          label="Who gets it"
          requiredMark
          placeholder="Choose who gets it"
          options={AUDIENCE_OPTIONS}
          value={form.audience}
          onChange={(event) => change({ audience: event.target.value as MessageForm['audience'] })}
          error={errors.audience}
        />
        <TextField
          label="Title"
          requiredMark
          maxLength={TITLE_MAX}
          value={form.title}
          onChange={(event) => change({ title: event.target.value })}
          error={errors.title}
        />
        <Textarea
          label="Message"
          requiredMark
          maxLength={BODY_MAX}
          hint={`Up to ${BODY_MAX} characters.`}
          value={form.body}
          onChange={(event) => change({ body: event.target.value })}
          error={errors.body}
        />
      </FormDialog>
    );
  }

  const body = messageBody(form);
  return (
    <ConfirmDialog
      open
      title="Send this message?"
      consequence={`It goes to ${AUDIENCES[body.audienceType].goesTo} of every active school. It cannot be taken back.`}
      confirmLabel="Send"
      cancelLabel="Back"
      tone="danger"
      loading={send.isPending}
      onCancel={() => {
        send.reset();
        setReviewing(false);
      }}
      onConfirm={() =>
        attempt<SentMessage>(
          (settled) => send.mutate({ body, idempotencyKey: keyForSend() }, settled),
          ({ recipientCount }) => {
            toast.success(
              recipientCount === 1
                ? 'Sending to 1 person'
                : `Sending to ${formatCount(recipientCount)} people`,
            );
            onClose();
          },
        )
      }
    >
      <div className="flex flex-col gap-3">
        {/* Above the message, and brought into view: a long one must not hide that nothing was sent. */}
        {send.isError ? (
          <div ref={reveal}>
            <WriteError error={send.error} overrides={SEND_ERROR_COPY} />
          </div>
        ) : null}
        {/* A long message makes the dialog scroll, so the keyboard needs somewhere inside to scroll it from. */}
        <div
          role="group"
          aria-label="The message"
          tabIndex={0}
          className="rounded-md border border-line bg-sunken p-3"
        >
          <p className="font-medium break-words">{body.title}</p>
          <p className="mt-1 text-body break-words whitespace-pre-line text-ink-secondary">{body.body}</p>
        </div>
      </div>
    </ConfirmDialog>
  );
}
