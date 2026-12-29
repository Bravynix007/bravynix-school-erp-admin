'use client';

import { useWords } from '@/words/words';
import { fullName } from '../display-name';
import { UPLOAD_ERRORS, type ErrorWords } from '../errors';
import { PersonPhoto } from '../person-photo';
import type { StaffMember } from './types';
import { useSetStaffPhoto } from './use-staff';

const PHOTO_ERRORS: ErrorWords = {
  ...UPLOAD_ERRORS,
  VALIDATION_FAILED: 'errorPhotoNotUsable',
  REFERENCE_INACTIVE: 'errorReferenceInactive',
  NOT_FOUND: 'errorStaffNotFound',
};

/** An active staff member's photo, which the Admin and the staff member themselves may change. */
export function StaffPhoto({ member }: { member: StaffMember }) {
  const t = useWords();
  return (
    <PersonPhoto
      name={fullName(member)}
      photoFileId={member.photoFileId}
      label={t('staffPhotoLabel')}
      change={useSetStaffPhoto(member)}
      errors={PHOTO_ERRORS}
    />
  );
}
