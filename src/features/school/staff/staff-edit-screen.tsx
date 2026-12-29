'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { ChosenRecord } from '../chosen-record';
import { fullName } from '../display-name';
import { EditRecord } from '../edit-record';
import type { MasterEntry } from '../masters/masters-api';
import { SetupOnly } from '../setup-only';
import { useSchoolToast } from '../toast';
import { useEditRead } from '../use-edit-read';
import { StaffForm } from './staff-form';
import { staffMemberHref } from './staff-href';
import { staffChange } from './staff-values';
import type { StaffMember } from './types';
import { useStaffFormLists } from './use-staff-form-lists';
import { useChangeStaff, useStaffMember } from './use-staff';

/** School setup → Teachers / Staff → one staff member → Edit (STF-04), for Owners and Institution Admins. */
export function StaffEditScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {() => <ChosenRecord notFound={t('errorStaffNotFound')}>{(id) => <EditById id={id} />}</ChosenRecord>}
    </SetupOnly>
  );
}

function EditById({ id }: { id: string }) {
  const t = useWords();
  const query = useStaffMember(id, { readAgain: true });
  const { form, ...edit } = useEditRead(query);
  const { categories, designations } = useStaffFormLists();
  const name = query.data ? fullName(query.data) : undefined;
  return (
    <>
      <PageHeader
        title={t('staffEditTitle')}
        breadcrumb={
          <Breadcrumbs
            label={t('webBreadcrumb')}
            items={[
              { label: t('staffTitle'), href: '/school/staff' },
              ...(name ? [{ label: name, href: staffMemberHref(id) }] : []),
              { label: t('staffEditTitle') },
            ]}
          />
        }
      />
      {/* A deactivated record cannot be edited (STF-04 is 404). */}
      <EditRecord
        query={query}
        formRef={form}
        edit={edit}
        lists={[categories, designations]}
        notFound={t('errorStaffNotFound')}
        removed={(member) => member.status === 0}
      >
        {(member, reload) => (
          // The form is shown once the lists it offers are read.
          <EditForm
            member={member}
            categories={categories.data!}
            designations={designations.data!}
            onReload={reload}
          />
        )}
      </EditRecord>
    </>
  );
}

function EditForm({
  member,
  categories,
  designations,
  onReload,
}: {
  member: StaffMember;
  categories: MasterEntry[];
  designations: MasterEntry[];
  onReload: () => Promise<void>;
}) {
  const t = useWords();
  const router = useRouter();
  const toast = useSchoolToast();
  const save = useChangeStaff(member.id);
  const oneAtATime = useOneAtATime();
  // What the form started from. Its version goes with the save, so a change made meanwhile is not written over.
  const [start] = useState(member);
  const href = staffMemberHref(start.id);
  return (
    <StaffForm
      institutionId={start.homeInstitutionId}
      existing={start}
      categories={categories}
      designations={designations}
      saving={save.isPending}
      error={save.error}
      cancelHref={href}
      onReload={() => void onReload()}
      onSave={(values) =>
        oneAtATime((release) =>
          save.mutate(staffChange(values, start.version), {
            onSuccess: () => {
              toast(t('staffSaved'));
              router.replace(href);
            },
            onError: release,
          }),
        )
      }
    />
  );
}
