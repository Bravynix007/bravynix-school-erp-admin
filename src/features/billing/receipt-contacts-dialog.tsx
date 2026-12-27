'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { LoadFailed } from '@/components/shell/load-failed';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toast';
import { fieldErrorsOf } from '@/lib/api/field-errors';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import {
  ADDRESS_MAX,
  contactsBody,
  contactsChanged,
  contactsFormErrors,
  contactsFormOf,
  EMAIL_MAX,
  type ContactsForm,
} from './receipt-contacts-form';
import type { ReceiptContacts } from './types';
import { useReceiptContacts, useSetReceiptContacts } from './use-receipt-contacts';

const TITLE = 'Receipt details';
const DESCRIPTION =
  'Printed on BravyNix receipts issued from now on. An issued receipt keeps its details unless you take it back and issue it again.';

/** PLT-74 and PLT-75: the email, phone and address a receipt prints. Mounted only while open. */
export function ReceiptContactsDialog({ onClose }: { onClose: () => void }) {
  const query = useReceiptContacts();

  if (!query.data) {
    return (
      <Dialog
        open
        onClose={onClose}
        title={TITLE}
        description={DESCRIPTION}
        footer={
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        }
      >
        {query.isError ? (
          <LoadFailed
            error={query.error}
            onRetry={() => void query.refetch()}
            list={{ href: '/dues', label: 'the dues' }}
          />
        ) : (
          <div role="status" aria-label="Loading">
            <Skeleton className="h-40 w-full" />
          </div>
        )}
      </Dialog>
    );
  }
  // Keyed by the version, so a Reload starts the form again from what is saved now.
  return (
    <ContactsFormDialog
      key={query.data.version}
      contacts={query.data}
      onReload={() => void query.refetch()}
      onClose={onClose}
    />
  );
}

function ContactsFormDialog({
  contacts,
  onReload,
  onClose,
}: {
  contacts: ReceiptContacts;
  onReload: () => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState<ContactsForm>(() => contactsFormOf(contacts));
  const [errors, setErrors] = useState<ReturnType<typeof contactsFormErrors>>({});
  const save = useSetReceiptContacts();
  const refused = fieldErrorsOf(save.error);
  const attempt = useGuardedWrite();

  const change = (field: keyof ContactsForm, value: string) => {
    // A refusal was about the old value: nothing of it may show beside the new one.
    if (save.isError) save.reset();
    setErrors({});
    setForm((current) => ({ ...current, [field]: value }));
  };

  return (
    <FormDialog
      title={TITLE}
      description={DESCRIPTION}
      submitLabel="Save"
      write={{ pending: save.isPending, error: save.error, onReload }}
      onClose={onClose}
      onSubmit={() => {
        const found = contactsFormErrors(form);
        setErrors(found);
        if (Object.keys(found).length > 0) return;
        const body = contactsBody(contacts, form);
        if (!contactsChanged(contacts, body)) onClose();
        else {
          attempt<ReceiptContacts>(
            (settled) => save.mutate(body, settled),
            () => {
              toast.success('Saved the receipt details');
              onClose();
            },
          );
        }
      }}
    >
      <TextField
        label="Email"
        type="email"
        requiredMark
        maxLength={EMAIL_MAX}
        value={form.email}
        onChange={(event) => change('email', event.target.value)}
        error={errors.email ?? refused.email}
      />
      <TextField
        label="Phone"
        hint="Leave it empty to print no phone number."
        type="tel"
        value={form.phone}
        onChange={(event) => change('phone', event.target.value)}
        error={errors.phone ?? refused.phone}
      />
      <TextField
        label="Address"
        hint="Leave it empty to print no address."
        maxLength={ADDRESS_MAX}
        value={form.address}
        onChange={(event) => change('address', event.target.value)}
        // Blank and too long cannot be sent from here, so a refusal is about a character the receipt has no font for.
        error={
          refused.address && 'Use English or an Indian language. The receipt cannot print other characters.'
        }
      />
    </FormDialog>
  );
}
