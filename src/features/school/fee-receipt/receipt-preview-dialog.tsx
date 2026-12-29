'use client';

import { useCallback, useMemo } from 'react';
import { Button, buttonClasses } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useWords } from '@/words/words';

/**
 * The sample receipt of FEE-18, to open in the browser's own viewer or to keep. It is not framed in the page: WebKit
 * refuses to frame a file a page fetched itself under this website's rule against being framed.
 */
export function ReceiptPreviewDialog({ pdf, onClose }: { pdf: Blob; onClose: () => void }) {
  const t = useWords();
  // Named a PDF whatever the answer called it: a web page opened from here would run as a page of this website.
  const file = useMemo(() => new Blob([pdf], { type: 'application/pdf' }), [pdf]);

  // Gives the link an address of the file, and takes it back when the link goes.
  const address = useCallback(
    (link: HTMLAnchorElement | null) => {
      if (!link) return;
      const url = URL.createObjectURL(file);
      link.href = url;
      return () => URL.revokeObjectURL(url);
    },
    [file],
  );

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('feeReceiptPreviewTitle')}
      description={t('feeReceiptPreviewNote')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('fileViewerClose')}
          </Button>
          <a ref={address} download="fee-receipt-preview.pdf" className={buttonClasses('secondary')}>
            {t('fileDownload')}
          </a>
          <a ref={address} target="_blank" rel="noopener" className={buttonClasses('primary')}>
            {t('webOpenInNewTab')}
          </a>
        </>
      }
    />
  );
}
