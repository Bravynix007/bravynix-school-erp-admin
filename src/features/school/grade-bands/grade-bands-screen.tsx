'use client';

import { PageHeader } from '@/components/shell/page-header';
import { useWords } from '@/words/words';
import { InstitutionScope } from '../institutions/institution-switcher';
import { RecordList } from '../record-list';
import { SetupOnly } from '../setup-only';
import { BAND_ERRORS } from './errors';
import { GradeBandDialog } from './grade-band-dialog';
import { useDeactivateGradeBand, useGradeBands } from './use-grade-bands';

/** School setup → Grade bands (GRD-01 to GRD-04), for Owners and Institution Admins. */
export function GradeBandsScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {(role) => (
        <>
          <PageHeader title={t('gradeBandsTitle')} meta={t('gradeBandsDetail')} />
          <InstitutionScope societyId={role.societyId}>
            {(institution) => <Bands institutionId={institution.id} />}
          </InstitutionScope>
        </>
      )}
    </SetupOnly>
  );
}

function Bands({ institutionId }: { institutionId: string }) {
  const t = useWords();
  const list = useGradeBands(institutionId);
  const deactivate = useDeactivateGradeBand(institutionId);
  return (
    <RecordList
      list={list}
      ofInstitution
      errors={BAND_ERRORS}
      caption={t('gradeBandsTitle')}
      name={{
        header: t('gradeBandName'),
        text: (band) => band.name,
        below: (band) =>
          band.description ? (
            <span className="text-caption wrap-anywhere text-ink-secondary">{band.description}</span>
          ) : null,
      }}
      columns={[
        {
          key: 'range',
          header: t('webRange'),
          cell: (band) => (
            <span className="flex flex-col max-md:items-end">
              <span className="whitespace-nowrap">
                {t('gradeBandRange', { min: band.minPercentage, max: band.maxPercentage })}
              </span>
              {band.gradePoint === null ? null : (
                <span className="text-caption text-ink-secondary">
                  {t('gradeBandPoint', { point: band.gradePoint })}
                </span>
              )}
            </span>
          ),
        },
      ]}
      empty={{ title: t('gradeBandsEmptyTitle'), description: t('gradeBandsEmptyMessage') }}
      // The rule is said over the bands it applies to.
      notice={
        list.data?.length ? (
          <p className="max-w-3xl text-body text-ink-secondary">{t('gradeBandsRule')}</p>
        ) : null
      }
      addLabel={t('gradeBandAdd')}
      editLabel={t('gradeBandEdit')}
      form={(band, onClose) => (
        <GradeBandDialog institutionId={institutionId} band={band} onClose={onClose} />
      )}
      deactivation={{
        label: t('gradeBandDeactivate'),
        title: (band) => t('gradeBandDeactivateTitle', { name: band.name }),
        consequence: t('gradeBandDeactivateMessage'),
        done: () => t('gradeBandDeactivated'),
        write: deactivate,
      }}
    />
  );
}
