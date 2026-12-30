'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useWords } from '@/words/words';
import { fullName } from './display-name';
import { PersonAvatar } from './person-avatar';

/** A student as a roll names them, such as a register or a marks sheet: the name opens the student. */
export function RollStudent({
  student,
  href,
  nameId,
  onLeave,
}: {
  student: { firstName: string; lastName: string | null; rollNumber: string; photoFileId: string | null };
  href: Route;
  /** Goes on the name, so that what is beside it can say whose it is. */
  nameId: string;
  /** The name was followed, away from this page. */
  onLeave?: () => void;
}) {
  const t = useWords();
  const name = fullName(student);
  return (
    <span className="flex min-w-0 items-center gap-3">
      <PersonAvatar name={name} photoFileId={student.photoFileId} />
      <span className="min-w-0">
        <Link
          id={nameId}
          href={href}
          // Kept clear of a bar of actions at the foot when the keyboard reaches it.
          className="block scroll-mb-32 font-medium wrap-anywhere hover:underline"
          onClick={(event) => {
            // With a key held it opens beside this page, which stays as it is.
            const beside = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
            if (!beside) onLeave?.();
          }}
        >
          {name}
        </Link>
        <span className="block text-caption text-ink-secondary">
          {t('studentsRoll', { roll: student.rollNumber })}
        </span>
      </span>
    </span>
  );
}
