'use client';

import type { UseMutationResult } from '@tanstack/react-query';
import { useEffect } from 'react';
import { PictureSection } from '@/components/shell/picture-section';
import { FieldMessage } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { reveal } from '@/lib/dom/reveal';
import { useWords } from '@/words/words';
import { UPLOAD_ERRORS } from '../errors';
import { WriteFailed } from '../write-failed';
import { PRESET_CODES, PRESET_WORDS } from './event-text';
import type { EventValues } from './event-values';

type Picture = EventValues['picture'];

/**
 * The picture of an event: one the app has, or one of the person's own, never both, the last choice winning. A picture
 * of one's own is sent for an Institution, so there is none to send while none is chosen.
 */
export function EventPictureField({
  preset,
  picture,
  upload,
  canSend,
  error,
  onPreset,
  onPicture,
}: {
  /** '' for none. */
  preset: string;
  picture: Picture;
  upload: UseMutationResult<string, Error, File>;
  /** Whether there is an Institution to send one for. */
  canSend: boolean;
  /** What a refused save said of the picture. */
  error?: string;
  onPreset: (code: string) => void;
  onPicture: (picture: Picture) => void;
}) {
  const t = useWords();
  // The address of a picture chosen here lasts until another takes its place.
  const address = picture?.url;
  useEffect(() => () => void (address?.startsWith('blob:') && URL.revokeObjectURL(address)), [address]);
  return (
    <>
      <Select
        label={t('eventFieldPicture')}
        value={preset}
        options={[
          { value: '', label: t('eventPictureNone') },
          ...PRESET_CODES.map((code) => ({ value: code, label: t(PRESET_WORDS[code]!) })),
        ]}
        onChange={(event) => onPreset(event.target.value)}
      />
      <div className="sm:col-span-2">
        <PictureSection
          name={t('eventPictureLabel')}
          imageUrl={picture?.url ?? null}
          preview={
            picture ? (
              // eslint-disable-next-line @next/next/no-img-element -- a static export has no image optimiser
              <img
                src={picture.url}
                alt={t('eventPictureLabel')}
                className="h-40 w-full max-w-sm rounded-lg bg-sunken object-cover"
              />
            ) : null
          }
          heading={t('eventPictureOwn')}
          note={t(
            upload.isPending
              ? 'eventUploadingWait'
              : canSend
                ? 'eventPictureLabel'
                : 'eventPictureChooseInstitution',
          )}
          editing={
            canSend
              ? {
                  inputLabel: t('eventPictureLabel'),
                  chooseLabel: picture ? t('filesChangePhoto') : t('filesAddPhoto'),
                  removeLabel: t('filesRemovePhoto'),
                  pending: upload.isPending ? 'upload' : null,
                  onFile: (file) =>
                    upload.mutate(file, {
                      onSuccess: (id) => onPicture({ id, url: URL.createObjectURL(file) }),
                    }),
                  onRemove: () => onPicture(null),
                }
              : undefined
          }
          error={
            upload.isError ? (
              <WriteFailed error={upload.error} words={UPLOAD_ERRORS} />
            ) : error ? (
              <div ref={reveal}>
                <FieldMessage controlId="event-picture" error={error} />
              </div>
            ) : null
          }
        />
      </div>
    </>
  );
}
