'use client';

import { useWords } from '@/words/words';
import { DetailCard } from '../details';
import { fullName } from '../display-name';
import type { ErrorWords } from '../errors';
import { aadhaarKind, IdentityNumber } from '../identity-number';
import type { StaffMember } from './types';
import { useRevealStaffAadhaar, useStaffAadhaar } from './use-staff';

/** The codes STF-11 and STF-12 add (API design 6.8, 10.9). */
const IDENTITY_ERRORS: ErrorWords = {
  INVALID_AADHAAR: 'errorAadhaarInvalid',
  AADHAAR_EXISTS_IN_SOCIETY: 'errorAadhaarExists',
  NOT_SET: 'errorAadhaarNotSet',
  REVEAL_LIMIT: 'errorRevealLimit',
  NOT_FOUND: 'errorStaffNotFound',
};

/** The Aadhaar number, masked, with a way to set it, clear it and show it whole for a reason. */
export function StaffIdentity({ member }: { member: StaffMember }) {
  const t = useWords();
  const change = useStaffAadhaar(member.id);
  const reveal = useRevealStaffAadhaar(member.id);
  const name = fullName(member);
  return (
    <DetailCard title={t('identityTitle')}>
      <IdentityNumber
        value={member.aadhaarMasked ?? null}
        words={{
          label: t('aadhaar'),
          set: t('aadhaarSet'),
          change: t('aadhaarChange'),
          clear: t('aadhaarClear'),
          clearTitle: t('aadhaarClearTitle', { name }),
          clearMessage: t('aadhaarClearMessage'),
          saved: t('aadhaarSaved'),
          cleared: t('aadhaarCleared'),
          invalid: t('aadhaarInvalid'),
          helper: t('aadhaarSetHelper'),
        }}
        kind={aadhaarKind('aadhaar')}
        errors={IDENTITY_ERRORS}
        change={change}
        reveal={reveal}
        // A deactivated record's number can still be shown (STF-12) but not changed (STF-11 is 404).
        changeable={member.status === 1}
      />
    </DetailCard>
  );
}
