'use client';

import { formatSchoolDate } from '@/lib/format/date';
import { useWords } from '@/words/words';
import { classSection } from './format';
import { HomeSection } from './home-section';
import type { HomeDiaryEntry } from './types';

/**
 * What a teacher wrote last, or what the child's section was told today (`byTeacher`: the day and the class are the
 * child's and known).
 */
export function DiaryCard({
  title,
  entries,
  byTeacher = false,
}: {
  title: string;
  entries: HomeDiaryEntry[];
  byTeacher?: boolean;
}) {
  const t = useWords();
  const about = (entry: HomeDiaryEntry) => {
    const teacher = entry.teacher?.displayName;
    if (byTeacher) return teacher ? t('homeDiaryBy', { teacher }) : '';
    return [classSection(entry.className, entry.sectionName), formatSchoolDate(entry.diaryDate), teacher]
      .filter(Boolean)
      .join(' · ');
  };
  return (
    <HomeSection
      title={title}
      empty={t('homeDiaryNone')}
      // A teacher's card leads to the diary; a parent has no diary page yet.
      more={byTeacher ? undefined : { href: '/school/diary', label: t('homeSeeAll') }}
    >
      {entries.map((entry) => {
        const meta = about(entry);
        return (
          <div key={entry.id}>
            <p className="text-body font-semibold break-words">{entry.subject.name}</p>
            {meta ? <p className="text-caption break-words text-ink-secondary">{meta}</p> : null}
            {/* An entry can run to 2,000 characters: Home shows its start. */}
            <p className="mt-1 line-clamp-3 text-body break-words whitespace-pre-line">{entry.description}</p>
          </div>
        );
      })}
    </HomeSection>
  );
}
