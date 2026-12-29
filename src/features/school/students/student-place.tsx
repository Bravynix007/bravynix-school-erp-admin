'use client';

import { useWords } from '@/words/words';
import { useClasses } from '../classes/use-classes';
import { sectionName } from '../section-options';
import { useSections } from '../sections/use-sections';
import type { Placement } from './types';

/** The class, section and roll number; the class and section are named once their lists are read. */
export function StudentPlace({
  institutionId,
  placement,
}: {
  institutionId: string;
  placement: Pick<Placement, 'classId' | 'sectionId' | 'rollNumber'>;
}) {
  const t = useWords();
  const schoolClass = useClasses(institutionId).data?.find((one) => one.id === placement.classId);
  const section = useSections(institutionId, placement.classId).data?.find(
    (one) => one.id === placement.sectionId,
  );
  const place = schoolClass && section ? sectionName(schoolClass.displayName, section.displayName) : null;
  return (
    <span className="block wrap-anywhere">
      {[place, t('studentsRoll', { roll: placement.rollNumber })].filter(Boolean).join(' · ')}
    </span>
  );
}
