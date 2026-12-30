'use client';

import { IconSpeakerphone } from '@tabler/icons-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useWords } from '@/words/words';
import { SendNoticeDialog } from './send-notice-dialog';
import type { NotifyTarget } from './types';

/** "Notify Asha", on the profile of a student or a staff member. */
export function NotifyButton({ target }: { target: NotifyTarget }) {
  const t = useWords();
  const [writing, setWriting] = useState(false);
  return (
    <>
      <Button
        variant="secondary"
        wrap
        className="min-w-0 wrap-anywhere"
        icon={<IconSpeakerphone size={16} aria-hidden="true" />}
        onClick={() => setWriting(true)}
      >
        {t('sendNotifyTitle', { name: target.name })}
      </Button>
      {writing ? <SendNoticeDialog target={target} onClose={() => setWriting(false)} /> : null}
    </>
  );
}
