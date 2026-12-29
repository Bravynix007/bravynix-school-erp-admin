'use client';

import { LogoSection } from '@/components/shell/logo-section';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ApiError } from '@/lib/api/api-error';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { logoErrorMessage } from '../errors';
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
      <LogoSection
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
        error={
          setLogo.isError ? (
            <ErrorBanner
              message={logoErrorMessage(t, setLogo.error)}
              code={setLogo.error instanceof ApiError ? setLogo.error.code : undefined}
            />
          ) : null
        }
      />
      <p role="status" className="sr-only">
        {pending === 'upload' ? t('filesUploadingLogo') : ''}
      </p>
    </>
  );
}
