'use client';

import { useWords } from '@/words/words';
import { fullName } from '../display-name';
import { UPLOAD_ERRORS, type ErrorWords } from '../errors';
import { PersonPhoto } from '../person-photo';
import type { Student } from './types';
import { useSetStudentPhoto } from './use-students';

const PHOTO_ERRORS: ErrorWords = {
  ...UPLOAD_ERRORS,
  VALIDATION_FAILED: 'errorPhotoNotUsable',
  NOT_FOUND: 'errorStudentNotFound',
};

/** An active student's photo on their profile. */
export function StudentPhoto({ student }: { student: Student }) {
  const t = useWords();
  return (
    <PersonPhoto
      name={fullName(student)}
      photoFileId={student.photoFileId}
      label={t('studentPhotoLabel')}
      change={useSetStudentPhoto(student)}
      errors={PHOTO_ERRORS}
    />
  );
}
