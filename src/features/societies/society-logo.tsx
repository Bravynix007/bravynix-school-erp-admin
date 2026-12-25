'use client';

import { WriteError } from '@/components/shell/write-error';
import { Button } from '@/components/ui/button';
import { EntityAvatar } from '@/components/ui/entity-avatar';
import { FileButton } from '@/components/ui/file-button';
import { useToast } from '@/components/ui/toast';
import { IMAGE_TYPES } from '@/lib/files/upload-file';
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

  return (
    <section aria-labelledby="society-logo-heading" className="flex flex-col gap-3">
      <h2 id="society-logo-heading" className="text-h3 font-semibold">
        Logo
      </h2>
      <div className="flex flex-wrap items-center gap-4">
        <EntityAvatar name={society.name} imageUrl={society.logoUrl} shape="square" size="lg" decorative />
        <p className="min-w-0 flex-1 text-caption text-ink-secondary">
          {hasLogo
            ? 'Shown in the app beside the Society’s name.'
            : 'No logo yet. The app shows the initials.'}{' '}
          {editable ? 'A JPEG, PNG or WebP picture up to 5 MB; a square one looks best.' : null}
        </p>
        {editable ? (
          <div className="flex items-center gap-2">
            <FileButton
              accept={IMAGE_TYPES}
              inputLabel="Logo picture"
              onFile={save}
              variant="secondary"
              size="sm"
              loading={setLogo.isPending && setLogo.variables !== null}
              aria-disabled={setLogo.isPending || undefined}
            >
              {hasLogo ? 'Replace logo' : 'Upload logo'}
            </FileButton>
            {hasLogo ? (
              <Button
                variant="tertiary"
                size="sm"
                loading={setLogo.isPending && setLogo.variables === null}
                aria-disabled={setLogo.isPending || undefined}
                onClick={() => save(null)}
              >
                Remove logo
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      {setLogo.isError ? (
        <WriteError
          error={setLogo.error}
          overrides={{ INVALID_STATE: 'This Society is deactivated, so its logo cannot change.' }}
        />
      ) : null}
    </section>
  );
}
