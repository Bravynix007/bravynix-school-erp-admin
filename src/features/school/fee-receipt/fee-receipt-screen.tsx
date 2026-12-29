'use client';

import { PageHeader } from '@/components/shell/page-header';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { InstitutionScope, useInstitutionGone } from '../institutions/institution-switcher';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { SetupOnly } from '../setup-only';
import { FeeReceiptForm } from './fee-receipt-form';
import { useReceiptSettings } from './use-fee-receipt';

/** School setup → Fee receipt (FEE-16 to FEE-18), for Owners and Institution Admins. */
export function FeeReceiptScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {(role) => (
        <>
          <PageHeader title={t('feeReceiptTitle')} meta={t('feeReceiptDetail')} />
          <InstitutionScope societyId={role.societyId}>
            {(institution) => <OfInstitution institutionId={institution.id} name={institution.name} />}
          </InstitutionScope>
        </>
      )}
    </SetupOnly>
  );
}

function OfInstitution({ institutionId, name }: { institutionId: string; name: string }) {
  const t = useWords();
  const query = useReceiptSettings(institutionId);
  const gone = useInstitutionGone(query.error);
  // The form starts from a read made since the page opened, not from an old copy whose save would be refused.
  if (!query.data || gone || (!query.isFetchedAfterMount && query.isFetching)) {
    return query.isError && !query.isFetching ? (
      <ReadFailed
        error={query.error}
        notFound={t('errorInstitutionNotFound')}
        onRetry={() => void query.refetch()}
      />
    ) : (
      <CardsSkeleton />
    );
  }
  return (
    <>
      {query.isError ? <RefreshFailed /> : null}
      <FeeReceiptForm
        institutionId={institutionId}
        schoolName={name}
        settings={query.data}
        onReload={async () => (await query.refetch()).isSuccess}
      />
    </>
  );
}
