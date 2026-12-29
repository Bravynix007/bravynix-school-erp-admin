'use client';

import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { TextField } from '@/components/ui/text-field';
import { useWords } from '@/words/words';
import { FormRow } from '../form-row';
import { PhoneFields, type Bound } from '../person-fields';
import type { ContactValues } from './staff-values';

/** One person to reach in an emergency. */
export function ContactFields({
  number,
  contact,
  field,
  primaryError,
  onPrimary,
  onRemove,
  takeFocus,
}: {
  /** The row's place in the list, from 1. */
  number: number;
  contact: ContactValues;
  /** `name` is what the API calls the field, where it differs. */
  field: (key: Exclude<keyof ContactValues, 'key' | 'isPrimary'>, name?: string) => Bound;
  /** Why the mark on this contact was refused. */
  primaryError: string | undefined;
  onPrimary: (value: boolean) => void;
  onRemove: () => void;
  takeFocus: boolean;
}) {
  const t = useWords();
  const errorId = useId();
  return (
    <FormRow title={t('staffContactRow', { number })} takeFocus={takeFocus}>
      <TextField label={t('staffContactName')} requiredMark {...field('contactName')} />
      <TextField label={t('staffContactRelationLabel')} {...field('relation')} />
      <PhoneFields
        numberLabel={t('phoneNumber')}
        countryCode={field('countryCode', 'phone.countryCode')}
        number={field('number', 'phone.number')}
        alternate={field('alternateNumber')}
      />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 sm:col-span-2">
        {/* At most one contact is primary: choosing one takes the mark from the other. */}
        <Switch
          label={t('staffPrimaryContact')}
          checked={contact.isPrimary}
          describedBy={primaryError ? errorId : undefined}
          onChange={onPrimary}
        />
        <Button variant="tertiary" size="sm" className="ml-auto" onClick={onRemove}>
          {t('staffRemoveContact', { number })}
        </Button>
        {primaryError ? (
          <p id={errorId} role="alert" className="w-full text-caption text-error">
            {primaryError}
          </p>
        ) : null}
      </div>
    </FormRow>
  );
}
