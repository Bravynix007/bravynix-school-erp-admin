'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useWords } from '@/words/words';
import { DetailCard } from '../details';
import { DeactivateStudentDialog } from './deactivate-student-dialog';
import { MoveDialog } from './move-dialog';
import { PromoteDialog } from './promote-dialog';
import type { Placement, Student } from './types';

/**
 * What an Owner or Admin does with an active student from their profile. A dialog stays while the profile is read
 * again, which may show the student deactivated: what it has to say is then still said.
 */
export function StudentManage({ student, onClosed }: { student: Student; onClosed: () => void }) {
  const t = useWords();
  // A move and a promotion start from the place held when they were asked for, which they themselves change.
  const [open, setOpen] = useState<
    { dialog: 'move' | 'promote'; placement: Placement } | { dialog: 'deactivate' } | null
  >(null);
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
            {/* A move and a promotion need the place they sit in now. */}
            {student.placement ? (
              <>
                <Button
                  variant="secondary"
                  onClick={() => setOpen({ dialog: 'move', placement: student.placement! })}
                >
                  {t('studentsMove')}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setOpen({ dialog: 'promote', placement: student.placement! })}
                >
                  {t('studentsPromote')}
                </Button>
              </>
            ) : null}
            <Button variant="secondary" onClick={() => setOpen({ dialog: 'deactivate' })}>
              {t('studentsDeactivate')}
            </Button>
          </div>
        </DetailCard>
      ) : null}
      {open?.dialog === 'move' ? (
        <MoveDialog student={student} placement={open.placement} onClose={close} />
      ) : null}
      {open?.dialog === 'promote' ? (
        <PromoteDialog scope={{ student, placement: open.placement }} onClose={close} />
      ) : null}
      {open?.dialog === 'deactivate' ? (
        <DeactivateStudentDialog student={student} onClose={close} onDone={close} />
      ) : null}
    </>
  );
}
