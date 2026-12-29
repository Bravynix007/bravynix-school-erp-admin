'use client';

import { useCallback } from 'react';
import { Button, buttonClasses } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useWords } from '@/words/words';

/** The sample receipt of FEE-18, in the browser's own PDF viewer. It is kept nowhere. */
export function ReceiptPreviewDialog({ pdf, onClose }: { pdf: Blob; onClose: () => void }) {
  const t = useWords();
  // Phone browsers mostly have no viewer of their own and would show an empty box: they get the file instead.
  const viewer = navigator.pdfViewerEnabled !== false;

  // Gives the element an address of the file, and takes it back when the element goes.
  const address = useCallback(
    (element: HTMLIFrameElement | HTMLAnchorElement | null) => {
      if (!element) return;
      const url = URL.createObjectURL(pdf);
      element.setAttribute(element instanceof HTMLAnchorElement ? 'href' : 'src', url);
      return () => URL.revokeObjectURL(url);
    },
    [pdf],
  );

  return (
    <Dialog
      open
      onClose={onClose}
      size="form"
      title={t('feeReceiptPreviewTitle')}
      description={t('feeReceiptPreviewNote')}
      footer={
        <Button variant="secondary" onClick={onClose}>
          {t('fileViewerClose')}
        </Button>
      }
    >
      {viewer ? (
        <iframe
          ref={address}
          title={t('feeReceiptPreviewTitle')}
          className="h-[60dvh] w-full rounded-md border border-line"
        />
      ) : (
        <div className="flex flex-col items-start gap-3">
          <p className="text-body">{t('feeReceiptPreviewFailed')}</p>
          <a ref={address} download="fee-receipt-preview.pdf" className={buttonClasses('primary', 'md')}>
            {t('fileDownload')}
          </a>
        </div>
      )}
    </Dialog>
  );
}
