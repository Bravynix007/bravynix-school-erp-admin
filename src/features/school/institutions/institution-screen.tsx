'use client';

import type { ReactNode } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { KeyValueList, type KeyValueItem } from '@/components/ui/key-value-list';
import { LinkButton } from '@/components/ui/link-button';
import { Mono } from '@/components/ui/mono';
import { ApiError } from '@/lib/api/api-error';
import { ROLE } from '@/lib/auth/me';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { SetupOnly } from '../setup-only';
import { boardName } from './board';
import { ChosenInstitution } from './chosen-institution';
import { DeactivateInstitution } from './deactivate-institution';
import { editInstitutionHref } from './institution-href';
import { InstitutionLogo } from './institution-logo';
import { InstitutionTrail } from './institution-trail';
import type { Institution } from './types';
import { useInstitution } from './use-institutions';

/** School setup → one Institution (INS-03). */
export function InstitutionScreen() {
  return (
    <SetupOnly>
      {(role) => (
        <ChosenInstitution>
          {(id) => <OneInstitution id={id} owner={role.roleCode === ROLE.societyOwner} />}
        </ChosenInstitution>
      )}
    </SetupOnly>
  );
}

function OneInstitution({ id, owner }: { id: string; owner: boolean }) {
  const t = useWords();
  const query = useInstitution(id);
  // One that was deactivated meanwhile is not shown from what was read before.
  const gone = query.error instanceof ApiError && query.error.code === 'NOT_FOUND';
  if (!query.data || gone) {
    return (
      <>
        <PageHeader
          title={t('institutionTitle')}
          breadcrumb={<InstitutionTrail items={[{ label: t('institutionTitle') }]} />}
        />
        {query.isError ? (
          <ReadFailed
            error={query.error}
            notFound={t('errorInstitutionNotFound')}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <CardsSkeleton />
        )}
      </>
    );
  }
  return <Details institution={query.data} owner={owner} stale={query.isError} />;
}

/** The rows of `entries` that have something to show. */
function given(entries: [label: string, value: ReactNode][]): KeyValueItem[] {
  return entries.flatMap(([label, value]) => (value ? [{ label, value }] : []));
}

function Details({
  institution,
  owner,
  stale,
}: {
  institution: Institution;
  owner: boolean;
  /** Reading it again failed. */
  stale: boolean;
}) {
  const t = useWords();
  const { address, phone } = institution;
  const code = (value: string | null) => (value ? <Mono>{value}</Mono> : null);
  return (
    <>
      <PageHeader
        title={institution.name}
        breadcrumb={<InstitutionTrail items={[{ label: institution.name }]} />}
        actions={
          owner ? (
            <>
              <LinkButton href={editInstitutionHref(institution.id)}>{t('institutionEdit')}</LinkButton>
              <DeactivateInstitution institution={institution} />
            </>
          ) : undefined
        }
      />
      <div className="flex max-w-3xl flex-col gap-4">
        {stale ? <RefreshFailed /> : null}
        <Card>
          <InstitutionLogo institution={institution} />
          <KeyValueList
            className="mt-6"
            items={given([
              [t('institutionCode'), code(institution.code)],
              [t('institutionPlace'), institution.place],
              [t('institutionBoard'), boardName(t, institution.boardCode)],
              [t('institutionAffiliation'), code(institution.affiliationNumber)],
              [t('institutionGstin'), code(institution.gstin)],
            ])}
          />
        </Card>
        <Card title={t('institutionContact')}>
          <KeyValueList
            items={given([
              [
                t('addressSection'),
                <span key="address" className="whitespace-pre-line">
                  {[address.line1, address.line2, address.pincode].filter(Boolean).join('\n')}
                </span>,
              ],
              [t('profileEmail'), institution.email],
              [t('institutionPhone'), phone ? `+${phone.countryCode} ${phone.number}` : null],
              [t('institutionTelephone'), institution.telephone],
            ])}
          />
        </Card>
        <Card title={t('institutionClassesOffered')}>
          {institution.classesOffered.length === 0 ? (
            <p className="text-body">{t('institutionNoClassesOffered')}</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {institution.classesOffered.map((category) => (
                <li key={category.id} className="text-body wrap-anywhere">
                  {category.name}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-6">
      {title ? <h2 className="mb-4 text-h3 font-semibold">{title}</h2> : null}
      {children}
    </div>
  );
}
