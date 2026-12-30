import type { ReactNode } from 'react';
import type { KeyValueItem } from '@/components/ui/key-value-list';
import { formatSchoolDate } from '@/lib/format/date';
import type { Translate } from '@/words/words';
import { genderName } from './person-names';

/** One block of a record's page. */
export function DetailCard({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-6">
      {title ? <h2 className="mb-4 text-h3 font-semibold wrap-anywhere">{title}</h2> : null}
      {children}
    </div>
  );
}

/** The rows of `entries` that have something to show. */
export function given(entries: [label: string, value: ReactNode][]): KeyValueItem[] {
  return entries.flatMap(([label, value]) => (value ? [{ label, value }] : []));
}

export function phoneText(phone: { countryCode: string; number: string } | null): string | null {
  return phone ? `+${phone.countryCode} ${phone.number}` : null;
}

/** The personal facts a profile shows of a person, to go through `given`. */
export function personalFacts(
  t: Translate,
  person: {
    gender: number | null;
    dateOfBirth: string | null;
    bloodGroup: string | null;
    nationality?: string | null;
  },
): [label: string, value: ReactNode][] {
  return [
    [t('personGender'), genderName(t, person.gender)],
    [t('personDateOfBirth'), person.dateOfBirth && formatSchoolDate(person.dateOfBirth)],
    [t('personBloodGroup'), person.bloodGroup],
    [t('personNationality'), person.nationality],
  ];
}
