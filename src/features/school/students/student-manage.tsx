'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useWords } from '@/words/words';
import { DetailCard } from '../details';
import { DeactivateStudentDialog } from './deactivate-student-dialog';
import { MoveDialog } from './move-dialog';
import type { Student } from './types';

/** What an Owner or Admin does with an active student from their profile. */
export function StudentManage({ student, onDeactivated }: { student: Student; onDeactivated: () => void }) {
  const t = useWords();
  const [open, setOpen] = useState<'move' | 'deactivate' | null>(null);
  const close = () => setOpen(null);
  return (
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
      {open === 'move' && student.placement ? (
        <MoveDialog student={student} placement={student.placement} onClose={close} />
      ) : null}
      {open === 'deactivate' ? (
        <DeactivateStudentDialog
          student={student}
          onClose={close}
          onDone={() => {
            close();
            onDeactivated();
          }}
        />
      ) : null}
    </DetailCard>
  );
}
