'use client';

import { PictureSection } from '@/components/shell/picture-section';
import { useFileLink } from '@/lib/files/use-file-link';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { fullName } from '../display-name';
import { DetailCard } from '../details';
import { UPLOAD_ERRORS, type ErrorWords } from '../errors';
import { WriteFailed } from '../write-failed';
import type { Student } from './types';
import { useSetStudentPhoto } from './use-students';

const PHOTO_ERRORS: ErrorWords = {
  ...UPLOAD_ERRORS,
  VALIDATION_FAILED: 'errorPhotoNotUsable',
  NOT_FOUND: 'errorStudentNotFound',
};

/** An active student's photo, added, changed or removed on their profile. */
export function StudentPhoto({ student }: { student: Student }) {
  const t = useWords();
  const link = useFileLink(student.photoFileId);
  const setPhoto = useSetStudentPhoto(student);
  const attempt = useGuardedWrite();
  const save = (file: File | null) => attempt((settled) => setPhoto.mutate(file, settled));
  const name = fullName(student);
  const pending = !setPhoto.isPending ? null : setPhoto.variables === null ? 'remove' : 'upload';
  return (
    <DetailCard>
      <PictureSection
        name={name}
        imageUrl={link ?? null}
        shape="circle"
        heading={t('profilePhotoOf', { name })}
        hideHeading
        note={t('studentPhotoLabel')}
        editing={{
          inputLabel: t('studentPhotoLabel'),
          chooseLabel: student.photoFileId ? t('filesChangePhoto') : t('filesAddPhoto'),
          removeLabel: t('filesRemovePhoto'),
          pending,
          onFile: save,
          onRemove: () => save(null),
        }}
        error={setPhoto.error ? <WriteFailed error={setPhoto.error} words={PHOTO_ERRORS} /> : null}
      />
      <p role="status" className="sr-only">
        {pending === 'upload' ? t('filesUploadingPhoto') : ''}
      </p>
    </DetailCard>
  );
}
