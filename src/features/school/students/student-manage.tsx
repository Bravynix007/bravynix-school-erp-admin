'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useWords } from '@/words/words';
import { DetailCard } from '../details';
import { DeactivateStudentDialog } from './deactivate-student-dialog';
import { MoveDialog } from './move-dialog';
import type { Student } from './types';

/**
 * What an Owner or Admin does with an active student from their profile. A dialog stays while the profile is read
 * again, which may show the student deactivated: what it has to say is then still said.
 */
export function StudentManage({ student, onClosed }: { student: Student; onClosed: () => void }) {
  const t = useWords();
  const [open, setOpen] = useState<'move' | 'deactivate' | null>(null);
  const close = () => {
    setOpen(null);
    // The button that opened it may be gone.
    onClosed();
  };
  return (
    <>
      {student.status === 1 ? (
        <DetailCard title={t('studentManageTitle')}>
          <div className="flex flex-wrap gap-2">
            {/* A move needs the place they sit in now. */}
            {student.placement ? (
              <Button variant="secondary" onClick={() => setOpen('move')}>
                {t('studentsMove')}
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => setOpen('deactivate')}>
              {t('studentsDeactivate')}
            </Button>
          </div>
        </DetailCard>
      ) : null}
      {open === 'move' && student.placement ? (
        <MoveDialog student={student} placement={student.placement} onClose={close} />
      ) : null}
      {open === 'deactivate' ? (
        <DeactivateStudentDialog student={student} onClose={close} onDone={close} />
      ) : null}
    </>
  );
}
