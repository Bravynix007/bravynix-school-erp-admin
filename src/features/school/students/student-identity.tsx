'use client';

import { useWords } from '@/words/words';
import { DetailCard } from '../details';
import type { ErrorWords } from '../errors';
import { IdentityNumber, type NumberKind } from '../identity-number';
import { fullName } from '../display-name';
import { aadhaarDigits, typedText } from '../person-values';
import type { Student } from './types';
import { useRevealAadhaar, useStudentNumber } from './use-students';

/** The codes STU-10 and STU-11 add. */
const IDENTITY_ERRORS: ErrorWords = {
  INVALID_AADHAAR: 'errorAadhaarInvalid',
  AADHAAR_DUPLICATE_IN_INSTITUTION: 'errorAadhaarDuplicateInInstitution',
  NOT_SET: 'errorAadhaarNotSet',
  REVEAL_LIMIT: 'errorRevealLimit',
  NOT_FOUND: 'errorStudentNotFound',
};

const AADHAAR: NumberKind = {
  field: 'aadhaarNumber',
  parse: aadhaarDigits,
  // Twelve digits, typed in fours.
  maxLength: 14,
  inputMode: 'numeric',
};

const CERTIFICATE: NumberKind = {
  field: 'birthCertificateNumber',
  parse: typedText,
  maxLength: 50,
  prefill: true,
};

/** The Aadhaar number, masked, and the birth certificate number, each with a way to set and clear it. */
export function StudentIdentity({ student }: { student: Student }) {
  const t = useWords();
  const aadhaar = useStudentNumber(student.id, 'aadhaarNumber');
  const certificate = useStudentNumber(student.id, 'birthCertificateNumber');
  const reveal = useRevealAadhaar(student.id);
  const name = fullName(student);
  // A deactivated student's numbers can still be shown (STU-11) but not changed (STU-10 is 404).
  const changeable = student.status === 1;
  return (
    <DetailCard title={t('studentFormIdentity')}>
      <div className="flex flex-col gap-5">
        <IdentityNumber
          value={student.identity.aadhaarMasked}
          words={{
            label: t('studentAadhaar'),
            set: t('aadhaarSet'),
            change: t('aadhaarChange'),
            clear: t('aadhaarClear'),
            clearTitle: t('aadhaarClearTitle', { name }),
            clearMessage: t('aadhaarClearMessage'),
            saved: t('aadhaarSaved'),
            savedElsewhere: t('aadhaarSavedElsewhere'),
            cleared: t('aadhaarCleared'),
            invalid: t('aadhaarInvalid'),
            helper: t('aadhaarSetHelper'),
          }}
          kind={AADHAAR}
          errors={IDENTITY_ERRORS}
          change={aadhaar}
          reveal={reveal}
          changeable={changeable}
        />
        <IdentityNumber
          value={student.identity.birthCertificateNumber}
          words={{
            label: t('studentBirthCertificate'),
            set: t('studentCertificateSet'),
            change: t('studentCertificateChange'),
            clear: t('studentCertificateClear'),
            clearTitle: t('studentCertificateClearTitle', { name }),
            clearMessage: t('studentCertificateClearMessage'),
            saved: t('studentCertificateSaved'),
            cleared: t('studentCertificateCleared'),
            invalid: t('studentCertificateRequired'),
          }}
          kind={CERTIFICATE}
          errors={IDENTITY_ERRORS}
          change={certificate}
          changeable={changeable}
        />
      </div>
    </DetailCard>
  );
}
