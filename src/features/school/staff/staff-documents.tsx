'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog } from '@/components/ui/dialog';
import { ScrollPicture } from '@/components/ui/scroll-picture';
import { Skeleton } from '@/components/ui/skeleton';
import { TextField } from '@/components/ui/text-field';
import { formProblems } from '@/lib/api/field-errors';
import { openDownload } from '@/lib/files/open-download';
import { DOCUMENT_TYPES } from '@/lib/files/upload-file';
import { fileLink } from '@/lib/files/use-file-link';
import { formatFileSize } from '@/lib/format/count';
import { formatSchoolDate, todayIst } from '@/lib/format/date';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite, useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { DetailCard } from '../details';
import type { ErrorWords } from '../errors';
import { FileField } from '../file-field';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { SaveRefused } from '../save-refused';
import { useSchoolToast } from '../toast';
import { useSchoolForm } from '../use-school-form';
import { WriteFailed } from '../write-failed';
import type { StaffDocument, StaffMember } from './types';
import { useAttachDocument, useDocumentUpload, useRemoveDocument, useStaffDocuments } from './use-staff';

/** The codes STF-14, STF-15, DOC-03 and FIL-03 add (API design 10.5b). */
const DOCUMENT_ERRORS: ErrorWords = {
  DUPLICATE: 'errorDocumentDuplicate',
  NOT_FOUND: 'errorDocumentNotFound',
};

/** The fields of the form, which say their own refusals, named as the API names them (STF-15). */
const FIELDS: ReadonlySet<string> = new Set(['title', 'fileId']);

/** A file the server will not take is refused under `fileId` (`INVALID_VALUE`), and worded there as the app does. */
const fieldWords = (field: string): ErrorWords =>
  field === 'fileId' ? { INVALID_VALUE: 'errorDocumentInvalid' } : {};

/** STF-15: a title is at most this long. */
const TITLE_MAX = 150;

/**
 * The files kept with a staff member (STF-14), to look at and to save. With `manage`, an Admin also adds one (STF-15)
 * and takes one off (DOC-03).
 */
export function StaffDocuments({ member, manage }: { member: StaffMember; manage: boolean }) {
  const t = useWords();
  const documents = useStaffDocuments(member.id);
  const remove = useRemoveDocument();
  const attempt = useGuardedWrite();
  const toast = useSchoolToast();
  const [removing, setRemoving] = useState<StaffDocument | null>(null);
  // A button that goes, with the document it removed or once a retry works, leaves the keyboard on the list.
  const [list, keepFocus] = useFocusIfLost<HTMLDivElement>();
  const close = () => {
    setRemoving(null);
    keepFocus();
  };
  return (
    <DetailCard title={t('staffTabDocuments')}>
      <div className="flex flex-col gap-4">
        <p className="text-caption text-ink-secondary">{t('staffDocumentsHelper')}</p>
        <div ref={list} tabIndex={-1} className="flex flex-col gap-3 rounded-md">
          {documents.data ? (
            <>
              {documents.isError ? <RefreshFailed /> : null}
              {documents.data.length === 0 ? (
                <p className="text-body">{t('staffDocumentsNone')}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-line-subtle">
                  {documents.data.map((document) => (
                    <DocumentItem
                      key={document.id}
                      document={document}
                      onRemove={
                        manage
                          ? () => {
                              remove.reset();
                              setRemoving(document);
                            }
                          : undefined
                      }
                    />
                  ))}
                </ul>
              )}
            </>
          ) : documents.isError ? (
            <ReadFailed
              error={documents.error}
              words={DOCUMENT_ERRORS}
              onRetry={() => void documents.refetch().then(keepFocus)}
            />
          ) : (
            <div role="status" aria-label={t('loading')}>
              <Skeleton className="h-16 w-full" />
            </div>
          )}
        </div>
        {manage ? <AddDocument member={member} /> : null}
      </div>
      {removing ? (
        <ConfirmDialog
          open
          tone="danger"
          title={t('staffDocumentRemoveTitle', { title: removing.title })}
          consequence={t('staffDocumentRemoveMessage')}
          confirmLabel={t('staffDocumentRemove')}
          cancelLabel={t('cancel')}
          loading={remove.isPending}
          onCancel={close}
          onConfirm={() =>
            attempt(
              (settled) => remove.mutate(removing.id, settled),
              () => {
                close();
                toast(t('staffDocumentRemoved', { title: removing.title }));
              },
            )
          }
        >
          {remove.error ? <WriteFailed error={remove.error} words={DOCUMENT_ERRORS} /> : null}
        </ConfirmDialog>
      ) : null}
    </DetailCard>
  );
}

/** One document: its title and file, a look at it when it is a picture, a way to save it and, for who may, to take it off. */
function DocumentItem({ document, onRemove }: { document: StaffDocument; onRemove?: () => void }) {
  const t = useWords();
  const download = useMutation({
    mutationFn: () => fileLink(document.file.id),
    onSuccess: ({ url }) => openDownload(url),
  });
  const oneAtATime = useOneAtATime();
  const [viewing, setViewing] = useState(false);
  const { fileName, sizeBytes, contentType } = document.file;
  const size = formatFileSize(sizeBytes);
  const titleId = useId();
  return (
    <li className="flex flex-col items-start gap-2 py-3 first:pt-0 last:pb-0">
      <div className="max-w-full min-w-0">
        <h3 id={titleId} className="text-body font-semibold wrap-anywhere">
          {document.title}
        </h3>
        <p className="text-caption wrap-anywhere text-ink-secondary">
          {fileName ? t('filesNameAndSize', { name: fileName, size }) : size}
        </p>
        <p className="text-caption text-ink-secondary">
          {t('staffDocumentOn', { date: formatSchoolDate(todayIst(new Date(document.createdAt))) })}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {/* A PDF is read once it is saved: its link always saves the file. */}
        {contentType.startsWith('image/') ? (
          <Button
            size="sm"
            variant="secondary"
            aria-label={t('staffDocumentViewLabel', { title: document.title })}
            onClick={() => setViewing(true)}
          >
            {t('fileView')}
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="secondary"
          aria-label={t('staffDocumentDownloadLabel', { title: document.title })}
          loading={download.isPending}
          onClick={() => oneAtATime((release) => download.mutate(undefined, { onSettled: release }))}
        >
          {t('fileDownload')}
        </Button>
        {onRemove ? (
          <Button size="sm" variant="tertiary" aria-describedby={titleId} onClick={onRemove}>
            {t('staffDocumentRemove')}
          </Button>
        ) : null}
      </div>
      {download.error ? <WriteFailed error={download.error} words={DOCUMENT_ERRORS} /> : null}
      {viewing ? <DocumentPicture document={document} onClose={() => setViewing(false)} /> : null}
    </li>
  );
}

/** A document that is a picture, shown. Its link is asked for when opened and let go of when closed. */
function DocumentPicture({ document, onClose }: { document: StaffDocument; onClose: () => void }) {
  const t = useWords();
  const link = useQuery({
    queryKey: ['school', 'document-picture', document.file.id],
    queryFn: () => fileLink(document.file.id),
    gcTime: 0,
    staleTime: Infinity,
    refetchOnReconnect: false,
  });
  const [body, rescue] = useFocusIfLost<HTMLDivElement>();
  return (
    <Dialog
      open
      onClose={onClose}
      size="form"
      title={document.title}
      footer={<Button onClick={onClose}>{t('fileViewerClose')}</Button>}
    >
      <div ref={body} tabIndex={-1} className="rounded-md">
        {link.data ? (
          <ScrollPicture
            src={link.data.url}
            alt={document.title}
            label={document.title}
            failedText={t('fileViewerNotShowable')}
          />
        ) : link.isError ? (
          <ReadFailed
            error={link.error}
            words={DOCUMENT_ERRORS}
            onRetry={() => void link.refetch().then(rescue)}
          />
        ) : (
          <div role="status" aria-label={t('loading')}>
            <Skeleton className="h-64 w-full" />
          </div>
        )}
      </div>
    </Dialog>
  );
}

/** A title and a file, which is sent as soon as it is chosen; the document is then added with both. */
function AddDocument({ member }: { member: StaffMember }) {
  const t = useWords();
  const toast = useSchoolToast();
  const upload = useDocumentUpload(member);
  const attach = useAttachDocument(member.id);
  const attempt = useGuardedWrite();
  const [title, setTitle] = useState('');
  const { body, ...form } = useSchoolForm<HTMLFormElement>(attach.error, fieldWords);
  const heading = useId();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (attach.isPending || upload.isPending) return;
    const problems = formProblems({
      title: title.trim() === '' && t('errorFieldRequired'),
      fileId: upload.data === undefined && t('errorFieldRequired'),
    });
    if (!form.accept(problems)) return;
    attempt(
      (settled) => attach.mutate({ title: title.trim(), fileId: upload.data! }, settled),
      () => {
        toast(t('staffDocumentAdded', { title: title.trim() }));
        setTitle('');
        upload.reset();
        attach.reset();
      },
    );
  }

  return (
    <form
      ref={body}
      noValidate
      onSubmit={submit}
      aria-labelledby={heading}
      className="flex flex-col items-start gap-3 border-t border-line-subtle pt-4"
    >
      <h3 id={heading} className="text-body font-semibold">
        {t('staffDocumentAddTitle')}
      </h3>
      <TextField
        label={t('staffDocumentTitle')}
        requiredMark
        maxLength={TITLE_MAX}
        className="w-full"
        value={title}
        error={form.errorOf('title')}
        onChange={(event) => {
          setTitle(event.target.value);
          form.edit('title');
        }}
      />
      <FileField
        upload={upload}
        accept={DOCUMENT_TYPES}
        chooseLabel={t('filesChooseDocument')}
        hint={t('filesDocumentHint')}
        disabled={attach.isPending}
        error={form.errorOf('fileId')}
        onFile={(file) => {
          attach.reset();
          form.edit('fileId');
          if (file) upload.mutate(file);
          else upload.reset();
        }}
      />
      <SaveRefused error={form.error} fields={FIELDS} words={DOCUMENT_ERRORS} />
      <Button
        type="submit"
        variant="secondary"
        loading={attach.isPending}
        aria-disabled={upload.isPending || undefined}
      >
        {t('staffDocumentAttach')}
      </Button>
    </form>
  );
}
