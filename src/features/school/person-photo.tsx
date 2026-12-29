'use client';

import type { UseMutationResult } from '@tanstack/react-query';
import { PictureSection } from '@/components/shell/picture-section';
import { useFileLink } from '@/lib/files/use-file-link';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { DetailCard } from './details';
import type { ErrorWords } from './errors';
import { WriteFailed } from './write-failed';

/** A person's photo, added, changed or removed on their profile. */
export function PersonPhoto({
  name,
  photoFileId,
  label,
  change,
  errors,
}: {
  name: string;
  photoFileId: string | null;
  /** What the photo is, such as "Student photo". */
  label: string;
  /** Sends a file and sets it; `null` takes the photo off. */
  change: UseMutationResult<unknown, unknown, File | null>;
  errors: ErrorWords;
}) {
  const t = useWords();
  const link = useFileLink(photoFileId);
  const attempt = useGuardedWrite();
  const save = (file: File | null) => attempt((settled) => change.mutate(file, settled));
  const pending = !change.isPending ? null : change.variables === null ? 'remove' : 'upload';
  return (
    <DetailCard>
      <PictureSection
        name={name}
        imageUrl={link ?? null}
        shape="circle"
        heading={t('profilePhotoOf', { name })}
        hideHeading
        note={label}
        editing={{
          inputLabel: label,
          chooseLabel: photoFileId ? t('filesChangePhoto') : t('filesAddPhoto'),
          removeLabel: t('filesRemovePhoto'),
          pending,
          onFile: save,
          onRemove: () => save(null),
        }}
        error={change.error ? <WriteFailed error={change.error} words={errors} /> : null}
      />
      <p role="status" className="sr-only">
        {pending === 'upload' ? t('filesUploadingPhoto') : ''}
      </p>
    </DetailCard>
  );
}
