'use client';

import { PictureSection } from '@/components/shell/picture-section';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { WriteFailed } from '../write-failed';
import { LOGO_ERRORS } from './errors';
import type { Institution } from './types';
import { useSetInstitutionLogo } from './use-institutions';

/** INS-11: the Institution's logo, which its Owners and Admins add, change or remove. */
export function InstitutionLogo({ institution }: { institution: Institution }) {
  const t = useWords();
  const setLogo = useSetInstitutionLogo(institution.id);
  const attempt = useGuardedWrite();
  const save = (file: File | null) => attempt((settled) => setLogo.mutate(file, settled));
  const hasLogo = institution.logoUrl !== null;
  const pending = !setLogo.isPending ? null : setLogo.variables === null ? 'remove' : 'upload';
  return (
    <>
      <PictureSection
        name={institution.name}
        imageUrl={institution.logoUrl}
        heading={t('logoOf', { name: institution.name })}
        hideHeading
        note={t('institutionLogoHint')}
        editing={{
          inputLabel: t('logoOf', { name: institution.name }),
          chooseLabel: hasLogo ? t('filesChangeLogo') : t('filesAddLogo'),
          removeLabel: t('filesRemoveLogo'),
          pending,
          onFile: save,
          onRemove: () => save(null),
        }}
        error={setLogo.isError ? <WriteFailed error={setLogo.error} words={LOGO_ERRORS} /> : null}
      />
      <p role="status" className="sr-only">
        {pending === 'upload' ? t('filesUploadingLogo') : ''}
      </p>
    </>
  );
}
