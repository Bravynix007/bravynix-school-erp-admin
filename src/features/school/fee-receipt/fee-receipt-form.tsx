'use client';

import { useId, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { EntityAvatar } from '@/components/ui/entity-avatar';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { TextField } from '@/components/ui/text-field';
import { ApiError } from '@/lib/api/api-error';
import { onlyFields } from '@/lib/api/field-errors';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import type { ErrorWords } from '../errors';
import { useSchoolToast } from '../toast';
import { useSchoolForm } from '../use-school-form';
import { WriteFailed } from '../write-failed';
import { choiceOf, choiceProblems, fieldsOf, type ReceiptFields } from './receipt-choice';
import { ReceiptPreviewDialog } from './receipt-preview-dialog';
import type { ReceiptSettings } from './types';
import { usePreviewReceipt, useSaveReceiptSettings } from './use-fee-receipt';

/** The codes these calls word differently under a field (API design 10.21a). */
const fieldWords = (field: string): ErrorWords =>
  field === 'address'
    ? { INVALID_VALUE: 'errorFeeReceiptAddress' }
    : { INVALID_FORMAT: 'errorFeeReceiptPhone' };

/** A 404 is the Institution having gone. */
const PAGE_ERRORS: ErrorWords = { NOT_FOUND: 'errorInstitutionNotFound' };

export function FeeReceiptForm({
  institutionId,
  schoolName,
  settings,
  onReload,
}: {
  institutionId: string;
  /** Names the logo. */
  schoolName: string;
  settings: ReceiptSettings;
  /** Reads what is stored again, and says whether that worked. */
  onReload: () => Promise<boolean>;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const save = useSaveReceiptSettings(institutionId);
  const preview = usePreviewReceipt(institutionId);
  const attempt = useGuardedWrite();
  const [fields, setFields] = useState(() => fieldsOf(settings));
  // A save answers with what is now stored, and a reload brings it: the form then shows that.
  const [filledFrom, setFilledFrom] = useState(settings.version);
  if (settings.version !== filledFrom) {
    setFilledFrom(settings.version);
    setFields(fieldsOf(settings));
  }
  const [shown, setShown] = useState<Blob | null>(null);
  // The refusal of whichever was asked last.
  const [asked, setAsked] = useState<'save' | 'preview'>('save');
  const { body, ...form } = useSchoolForm<HTMLFormElement>(
    asked === 'save' ? save.error : preview.error,
    fieldWords,
  );
  const busy = save.isPending || preview.isPending;
  const { profile } = settings;
  const logoHintId = useId();

  const change = (patch: Partial<ReceiptFields>) => {
    setFields((held) => ({ ...held, ...patch }));
    form.edit(...Object.keys(patch));
  };

  /** Sends what the form holds, unless the form can tell it is wrong. */
  const send = (action: 'save' | 'preview') => {
    if (busy) return;
    setAsked(action);
    const choice = choiceOf(fields, settings);
    if (!form.accept(choiceProblems(t, fields, choice))) return;
    if (action === 'preview') {
      attempt<Blob>((settled) => preview.mutate(choice, settled), setShown);
      return;
    }
    attempt(
      (settled) => save.mutate({ choice, version: settings.version }, settled),
      () => toast(t('feeReceiptSaved')),
    );
  };

  // A refused line is said under its field while the field is on the screen; anything else above the buttons.
  const onScreen = new Set([
    ...(fields.showAddress ? ['address'] : []),
    ...(fields.showPhone ? ['phone'] : []),
  ]);
  const unsaid = form.error && !onlyFields(form.error, onScreen) ? form.error : null;

  return (
    <form
      ref={body}
      noValidate
      className="flex max-w-3xl flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        send('save');
      }}
    >
      <Card>
        <Switch
          label={t('feeReceiptLogo')}
          checked={fields.showLogo}
          disabled={busy}
          describedBy={logoHintId}
          onChange={(showLogo) => change({ showLogo })}
        />
        <p id={logoHintId} className="text-caption text-ink-secondary">
          {t('feeReceiptLogoSubtitle')}
        </p>
        {profile.logoUrl === null ? (
          <p className="text-body">{t('feeReceiptNoLogo')}</p>
        ) : !profile.logoPrintable ? (
          <InlineAlert tone="warning">{t('feeReceiptLogoNotPrintable')}</InlineAlert>
        ) : (
          <EntityAvatar name={schoolName} imageUrl={profile.logoUrl} size="lg" shape="square" />
        )}
      </Card>
      <Card>
        <Switch
          label={t('feeReceiptAddress')}
          checked={fields.showAddress}
          disabled={busy}
          onChange={(showAddress) => change({ showAddress })}
        />
        {fields.showAddress ? (
          <Textarea
            label={t('feeReceiptAddressField')}
            hint={profile.address === null ? t('feeReceiptNotInProfile') : t('feeReceiptAddressFromProfile')}
            rows={3}
            maxLength={300}
            readOnly={busy}
            value={fields.address}
            error={form.errorOf('address')}
            onChange={(event) => change({ address: event.target.value })}
          />
        ) : null}
      </Card>
      <Card>
        <Switch
          label={t('feeReceiptPhone')}
          checked={fields.showPhone}
          disabled={busy}
          onChange={(showPhone) => change({ showPhone })}
        />
        {fields.showPhone ? (
          <TextField
            label={t('feeReceiptPhoneField')}
            hint={profile.phone === null ? t('feeReceiptNotInProfile') : t('feeReceiptPhoneFromProfile')}
            type="tel"
            maxLength={20}
            readOnly={busy}
            value={fields.phone}
            error={form.errorOf('phone')}
            onChange={(event) => change({ phone: event.target.value })}
          />
        ) : null}
      </Card>

      {unsaid ? (
        <WriteFailed
          error={unsaid}
          words={PAGE_ERRORS}
          action={
            // Someone else saved first: what is stored is read again before another Save can succeed.
            unsaid instanceof ApiError && unsaid.code === 'VERSION_CONFLICT' ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  void onReload().then((read) => {
                    if (!read) return;
                    save.reset();
                    // This button goes with the refusal; what was read is then looked over from the top.
                    body.current?.querySelector<HTMLElement>('[role="switch"]')?.focus();
                  })
                }
              >
                {t('institutionReload')}
              </Button>
            ) : undefined
          }
        />
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={save.isPending} aria-disabled={preview.isPending || undefined}>
          {t('feeReceiptSave')}
        </Button>
        <Button
          variant="secondary"
          loading={preview.isPending}
          aria-disabled={save.isPending || undefined}
          onClick={() => send('preview')}
        >
          {t('feeReceiptPreview')}
        </Button>
      </div>
      {shown ? <ReceiptPreviewDialog pdf={shown} onClose={() => setShown(null)} /> : null}
    </form>
  );
}

function Card({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">{children}</div>;
}
