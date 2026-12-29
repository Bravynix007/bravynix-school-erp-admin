'use client';

import { PageHeader } from '@/components/shell/page-header';
import { useWords } from '@/words/words';
import { InstitutionScope, useInstitutionGone } from '../institutions/institution-switcher';
import { TeacherOnly } from '../setup-only';
import { useOwnWeek } from './use-timetable';
import { Week } from './week';

/** A teacher's own week at an Institution (TT-01), read only. */
export function TimetableScreen() {
  const t = useWords();
  return (
    <TeacherOnly>
      {({ societyId }) => (
        <>
          <PageHeader title={t('timetableTitle')} />
          <InstitutionScope societyId={societyId}>
            {(institution) => <OwnWeek institutionId={institution.id} />}
          </InstitutionScope>
        </>
      )}
    </TeacherOnly>
  );
}

function OwnWeek({ institutionId }: { institutionId: string }) {
  const week = useOwnWeek(institutionId);
  // A 404 can be the whole Institution's, which the switcher then drops.
  useInstitutionGone(week.error);
  return <Week query={week} ownWeek />;
}
