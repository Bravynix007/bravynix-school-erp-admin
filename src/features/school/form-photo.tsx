'use client';

import { useMutation, type UseMutationResult } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { PictureSection } from '@/components/shell/picture-section';
import { useFileLink } from '@/lib/files/use-file-link';
import { uploadPhoto } from '@/lib/files/upload-picture';
import { useWords } from '@/words/words';
import { UPLOAD_ERRORS } from './errors';
import { WriteFailed } from './write-failed';

/** Sends a photo for a person's form, and answers with the file's ID. */
export function usePhotoUpload(purpose: number, institutionId: string) {
  return useMutation({ mutationFn: (file: File) => uploadPhoto({ purpose, institutionId }, file) });
}

/**
 * The photo on the form of a student or a staff member. A new one is sent at once and set when the form is saved; a
 * saved one is taken off on the profile.
 */
export function FormPhoto({
  name,
  label,
  stored,
  chosen,
  upload,
  onChange,
}: {
  /** Whose photo, for the initials shown while there is none. */
  name: string;
  /** "Student photo". */
  label: string;
  /** The photo the record has. */
  stored: string | null;
  /** The one uploaded for this form. */
  chosen: string | null;
  upload: UseMutationResult<string, Error, File>;
  onChange: (fileId: string | null) => void;
}) {
  const t = useWords();
  const link = useFileLink(stored);
  // The picture just chosen is shown from the file itself.
  const [preview, setPreview] = useState<string>();
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  const picture = preview ?? link;
  return (
    <div className="rounded-xl border border-line bg-surface p-6">
      <PictureSection
        name={name || label}
        imageUrl={picture ?? null}
        shape="circle"
        heading={t('personFormPhoto')}
        note={upload.isPending ? t('personUploadingWait') : stored && !chosen ? t('personPhotoKept') : label}
        editing={{
          inputLabel: label,
          chooseLabel: picture ? t('filesChangePhoto') : t('filesAddPhoto'),
          removeLabel: t('filesRemovePhoto'),
          pending: upload.isPending ? 'upload' : null,
          onFile: (file) =>
            upload.mutate(file, {
              onSuccess: (id) => {
                onChange(id);
                setPreview(URL.createObjectURL(file));
              },
            }),
          // Only the one chosen here is taken off.
          onRemove: chosen
            ? () => {
                onChange(null);
                setPreview(undefined);
              }
            : undefined,
        }}
        error={upload.isError ? <WriteFailed error={upload.error} words={UPLOAD_ERRORS} /> : null}
      />
    </div>
  );
}
