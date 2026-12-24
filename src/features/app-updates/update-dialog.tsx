'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { WriteError } from '@/components/shell/write-error';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toast';
import { fieldErrorsOf } from '@/lib/api/field-errors';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import type { AppVersion, UpdateAppVersionBody } from './types';
import {
  isChanged,
  PLATFORMS,
  stopsPhones,
  updateBody,
  updateFormErrors,
  updateFormOf,
  URL_MAX,
  type UpdateForm,
} from './update-form';
import { useSetAppVersion } from './use-app-updates';

/**
 * PLT-58: the oldest version of one platform's app that may still be used. Raising it stops phones at once, so that
 * is confirmed first. Mounted only while open; the page keys it by the row's `version`, so a Reload starts it again
 * from the latest settings.
 */
export function UpdateDialog({
  row,
  onReload,
  onClose,
}: {
  row: AppVersion;
  onReload: () => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState<UpdateForm>(() => updateFormOf(row));
  const [errors, setErrors] = useState<ReturnType<typeof updateFormErrors>>({});
  const [confirming, setConfirming] = useState(false);
  const save = useSetAppVersion(row.platform);
  const refused = fieldErrorsOf(save.error);
  const attempt = useGuardedWrite();
  const { name, app } = PLATFORMS[row.platform];
  const body = updateBody(row, form);

  const change = (field: keyof UpdateForm, value: string) => {
    // A refusal was about the old value: nothing of it may show beside the new one, or in the confirmation.
    if (save.isError) save.reset();
    setErrors({});
    setForm((current) => ({ ...current, [field]: value }));
  };
  const send = (request: UpdateAppVersionBody) =>
    attempt<AppVersion>(
      (settled) => save.mutate(request, settled),
      () => {
        toast.success(`Saved the ${name} app settings`);
        onClose();
      },
    );

  if (confirming) {
    return (
      <ConfirmDialog
        open
        title={`Force the ${name} update?`}
        consequence={`Anyone with ${app} older than ${body.minimumVersion} is stopped until they update. Check that version ${body.minimumVersion} can be downloaded from the link: if it cannot, they cannot use the app until you change this.`}
        confirmLabel="Force update"
        cancelLabel="Back"
        tone="danger"
        loading={save.isPending}
        onCancel={() => {
          // A refusal that names a field is read beside it, so it stays for the form; any other goes.
          if (!refused.minimumVersion && !refused.updateUrl) save.reset();
          setConfirming(false);
        }}
        onConfirm={() => send(body)}
      >
        <div className="flex flex-col gap-3">
          {save.isError ? <WriteError error={save.error} onReload={onReload} /> : null}
          <p className="rounded-md border border-line bg-sunken p-3 text-body break-all">{body.updateUrl}</p>
        </div>
      </ConfirmDialog>
    );
  }

  return (
    <FormDialog
      title={`${name} app`}
      description="Older versions than the one you name here must update before they can be used."
      submitLabel={stopsPhones(row, body) ? 'Review' : 'Save'}
      write={{ pending: save.isPending, error: save.error, onReload }}
      onClose={onClose}
      onSubmit={() => {
        const found = updateFormErrors(form);
        setErrors(found);
        if (Object.keys(found).length > 0) return;
        if (!isChanged(row, body)) onClose();
        else if (stopsPhones(row, body)) setConfirming(true);
        else send(body);
      }}
    >
      <TextField
        label="Oldest version allowed"
        hint="Like 1.2.0. Leave it empty to force no update."
        inputMode="decimal"
        value={form.minimumVersion}
        onChange={(event) => change('minimumVersion', event.target.value)}
        error={errors.minimumVersion ?? refused.minimumVersion}
      />
      <TextField
        label="Download link"
        hint="Where the current app is downloaded from."
        type="url"
        maxLength={URL_MAX}
        value={form.updateUrl}
        onChange={(event) => change('updateUrl', event.target.value)}
        error={errors.updateUrl ?? refused.updateUrl}
      />
    </FormDialog>
  );
}
