'use client';

import { PictureSection } from '@/components/shell/picture-section';
import { WriteError } from '@/components/shell/write-error';
import { useToast } from '@/components/ui/toast';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import type { Society } from './types';
import { useSetSocietyLogo } from './use-societies';

/**
 * PLT-48: the Society's logo, shown in the app beside its name. The operator uploads or replaces it, or removes it;
 * a deactivated Society's logo is shown but cannot change (the API refuses).
 */
export function SocietyLogo({ society }: { society: Society }) {
  const toast = useToast();
  const setLogo = useSetSocietyLogo(society.id);
  const attempt = useGuardedWrite();
  const editable = society.status !== 0;
  const hasLogo = society.logoUrl !== null;

  const save = (file: File | null) =>
    attempt(
      (settled) => setLogo.mutate(file, settled),
      () => toast.success(file === null ? 'Logo removed' : 'Logo saved'),
    );

  const pending = !setLogo.isPending ? null : setLogo.variables === null ? 'remove' : 'upload';
  return (
    <PictureSection
      name={society.name}
      imageUrl={society.logoUrl}
      heading="Logo"
      note={
        <>
          {hasLogo
            ? 'Shown in the app beside the Society’s name.'
            : 'No logo yet. The app shows the initials.'}{' '}
          {editable ? 'A JPEG, PNG or WebP picture up to 5 MB; a square one looks best.' : null}
        </>
      }
      editing={
        editable
          ? {
              inputLabel: 'Logo picture',
              chooseLabel: hasLogo ? 'Replace logo' : 'Upload logo',
              removeLabel: 'Remove logo',
              pending,
              onFile: save,
              onRemove: () => save(null),
            }
          : undefined
      }
      error={
        setLogo.isError ? (
          <WriteError
            error={setLogo.error}
            overrides={{ INVALID_STATE: 'This Society is deactivated, so its logo cannot change.' }}
          />
        ) : null
      }
    />
  );
}
