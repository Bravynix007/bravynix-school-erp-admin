'use client';

import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { useSchoolToast } from '../toast';
import { WriteFailed } from '../write-failed';
import { EXAM_GONE_ERRORS } from './errors';
import type { Exam } from './types';
import { usePublishDatesheet } from './use-exam-papers';

/** The question before a datesheet is published (EXM-09). `onClose` is called however it ends. */
export function PublishDatesheetDialog({ exam, onClose }: { exam: Exam; onClose: () => void }) {
  const t = useWords();
  const toast = useSchoolToast();
  const publish = usePublishDatesheet(exam.institutionId, exam.id);
  const attempt = useGuardedWrite();
  return (
    <ConfirmDialog
      open
      title={t('datesheetPublishTitle')}
      consequence={t('datesheetPublishMessage')}
      confirmLabel={t('datesheetPublish')}
      cancelLabel={t('cancel')}
      loading={publish.isPending}
      onCancel={onClose}
      onConfirm={() =>
        attempt(
          (settled) => publish.mutate(undefined, settled),
          () => {
            onClose();
            toast(t('examDatesheetPublished'));
          },
        )
      }
    >
      {publish.error ? <WriteFailed error={publish.error} words={EXAM_GONE_ERRORS} /> : null}
    </ConfirmDialog>
  );
}
