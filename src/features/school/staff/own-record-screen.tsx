'use client';

import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { EmptyState } from '@/components/ui/empty-state';
import { ApiError } from '@/lib/api/api-error';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { fullName } from '../display-name';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { TeacherOnly } from '../setup-only';
import { STAFF_ERRORS } from './errors';
import { StaffDetails } from './staff-details';
import { StaffDocuments } from './staff-documents';
import { StaffPhoto } from './staff-photo';
import { useStaffMember } from './use-staff';

/**
 * Profile → My details: a teacher's own staff record and documents (STF-03, STF-14), to read. They change only their
 * photo (STF-16); the school's Admin edits the rest.
 */
export function OwnRecordScreen() {
  const t = useWords();
  return (
    <TeacherOnly>
      {(role) =>
        role.staffMemberId ? (
          <OwnRecord id={role.staffMemberId} />
        ) : (
          <EmptyState title={t('errorStaffNotFound')} />
        )
      }
    </TeacherOnly>
  );
}

function OwnRecord({ id }: { id: string }) {
  const t = useWords();
  const query = useStaffMember(id);
  const member = query.data;
  const gone = query.error instanceof ApiError && query.error.code === 'NOT_FOUND';
  const shown = member && !gone ? member : null;
  const name = shown ? fullName(shown) : t('staffOwnTitle');
  return (
    <>
      <PageHeader
        title={name}
        meta={t('staffOwnDetail')}
        breadcrumb={
          <Breadcrumbs
            label={t('webBreadcrumb')}
            items={[{ label: t('profileTitle'), href: '/school/profile' }, { label: t('staffOwnTitle') }]}
          />
        }
      />
      {shown ? (
        <div className="flex max-w-3xl flex-col gap-4">
          {query.isError ? <RefreshFailed /> : null}
          {shown.status === 1 ? <StaffPhoto member={shown} /> : null}
          <StaffDetails member={shown} />
          <StaffDocuments member={shown} manage={false} />
        </div>
      ) : query.isError ? (
        <ReadFailed error={query.error} words={STAFF_ERRORS} onRetry={() => void query.refetch()} />
      ) : (
        <CardsSkeleton />
      )}
    </>
  );
}
