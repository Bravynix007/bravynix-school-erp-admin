import type { Column } from '@/components/ui/data-table';
import { Mono } from '@/components/ui/mono';
import type { Translate } from '@/words/words';
import { fullName } from '../display-name';
import { PersonNameCell } from '../person-name-cell';
import type { StudentSummary } from './types';

/** The columns every list of students has: who they are, where they sit and their roll number. */
export function studentColumns(
  t: Translate,
  sections: { id: string; name: string }[],
): Column<StudentSummary>[] {
  return [
    {
      key: 'name',
      header: t('studentProfileTitle'),
      primary: true,
      cell: (student) => (
        <PersonNameCell
          name={fullName(student)}
          photoFileId={student.photoFileId}
          blocked={student.isBlocked ? t('studentsBlocked') : null}
        />
      ),
    },
    {
      key: 'place',
      header: t('studentFormPlacement'),
      // Nothing for a section that is no longer offered.
      cell: (student) => (
        <span className="wrap-anywhere">
          {sections.find((section) => section.id === student.placement.sectionId)?.name ?? '—'}
        </span>
      ),
    },
    {
      key: 'roll',
      header: t('studentRollNumber'),
      cell: (student) => <Mono className="wrap-anywhere">{student.placement.rollNumber}</Mono>,
    },
  ];
}
