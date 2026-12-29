'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { EmptyState } from '@/components/ui/empty-state';
import { KeyValueList, type KeyValueItem } from '@/components/ui/key-value-list';
import { Mono } from '@/components/ui/mono';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { SetupOnly } from '../setup-only';
import { boardName } from './board';
import { InstitutionLogo } from './institution-logo';
import type { Institution } from './types';
import { useInstitution } from './use-institutions';

/** School setup → one Institution (INS-03). The ID is a query parameter, because the website is a static export. */
export function InstitutionScreen() {
  return (
    <SetupOnly>
      {() => (
        // `useSearchParams` needs a Suspense boundary in a static export.
        <Suspense fallback={<CardsSkeleton />}>
          <ChosenInstitution />
        </Suspense>
      )}
    </SetupOnly>
  );
}

function ChosenInstitution() {
  const t = useWords();
  const id = useSearchParams().get('id') || null;
  if (id === null) return <EmptyState title={t('errorInstitutionNotFound')} />;
  return <OneInstitution key={id} id={id} />;
}

function OneInstitution({ id }: { id: string }) {
  const t = useWords();
  const query = useInstitution(id);
  const trail = (current: string) => (
    <Breadcrumbs
      label={t('webBreadcrumb')}
      items={[{ label: t('institutionsTitle'), href: '/school/institutions' }, { label: current }]}
    />
  );
  if (!query.data) {
    return (
      <>
        <PageHeader title={t('institutionTitle')} breadcrumb={trail(t('institutionTitle'))} />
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
  return <Details institution={query.data} stale={query.isError} breadcrumb={trail(query.data.name)} />;
}

/** The rows of `entries` that have something to show. */
function given(entries: [label: string, value: ReactNode][]): KeyValueItem[] {
  return entries.flatMap(([label, value]) => (value ? [{ label, value }] : []));
}

function Details({
  institution,
  stale,
  breadcrumb,
}: {
  institution: Institution;
  /** Reading it again failed. */
  stale: boolean;
  breadcrumb: ReactNode;
}) {
  const t = useWords();
  const { address, phone } = institution;
  const code = (value: string | null) => (value ? <Mono>{value}</Mono> : null);
  return (
    <>
      <PageHeader title={institution.name} breadcrumb={breadcrumb} />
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
