'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ApiError } from '@/lib/api/api-error';
import { useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { useSchoolToast } from '../toast';
import { institutionErrorMessage } from './errors';
import type { Institution } from './types';
import { useDeactivateInstitution } from './use-institutions';

/** INS-05: an Owner takes an Institution out of use, after being told what that does. */
export function DeactivateInstitution({ institution }: { institution: Institution }) {
  const t = useWords();
  const router = useRouter();
  const toast = useSchoolToast();
  const deactivate = useDeactivateInstitution(institution.id);
  const oneAtATime = useOneAtATime();
  const [asking, setAsking] = useState(false);

  const confirm = () =>
    oneAtATime((release) =>
      deactivate.mutate(undefined, {
        onSuccess: () => {
          setAsking(false);
          toast(t('institutionDeactivated'));
          router.replace('/school/institutions');
        },
        onError: release,
      }),
    );

  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          deactivate.reset();
          setAsking(true);
        }}
      >
        {t('institutionDeactivate')}
      </Button>
      <ConfirmDialog
        open={asking}
        tone="danger"
        title={t('institutionDeactivateTitle', { name: institution.name })}
        consequence={t('institutionDeactivateMessage')}
        confirmLabel={t('institutionDeactivate')}
        cancelLabel={t('cancel')}
        loading={deactivate.isPending}
        onConfirm={confirm}
        onCancel={() => setAsking(false)}
      >
        {deactivate.isError ? (
          <ErrorBanner
            message={institutionErrorMessage(t, deactivate.error)}
            code={deactivate.error instanceof ApiError ? deactivate.error.code : undefined}
          />
        ) : null}
      </ConfirmDialog>
    </>
  );
}
