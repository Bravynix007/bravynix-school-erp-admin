'use client';

import { useState, type ReactNode } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog } from '@/components/ui/dialog';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { useIdempotencyKey } from '@/lib/api/idempotency';
import { focusOnArrival } from '@/lib/dom/focus-on-arrival';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords, type Translate } from '@/words/words';
import { useAcademicYears } from '../academic-years/use-academic-years';
import { CardsSkeleton } from '../cards-skeleton';
import { fullName } from '../display-name';
import type { ErrorWords } from '../errors';
import { ReadFailed } from '../read-failed';
import { SaveRefused } from '../save-refused';
import { useSectionOptions } from '../section-options';
import { useSchoolForm } from '../use-school-form';
import { warningLines } from './errors';
import { laterYears, likelyTarget, sectionsOf, type PromotionPlace } from './promotion';
import type { ClassPromotion, Placement, PromotionTarget, Student } from './types';
import { usePromote, type Promoted } from './use-students';

/** The codes STU-09 and PRM-01 add (API design 10.7). */
const PROMOTION_ERRORS: ErrorWords = {
  TARGET_YEAR_NOT_AFTER_SOURCE: 'errorPromotionYearNotAfter',
  TARGET_CLASS_BELOW_SOURCE: 'errorPromotionClassBelow',
  NOT_FINAL_CLASS: 'errorPromotionNotFinalClass',
  ALREADY_ENROLLED: 'errorPromotionAlreadyEnrolled',
  BATCH_TOO_LARGE: 'errorPromotionTooLarge',
  ROLL_NUMBER_TAKEN: 'errorRollNumberTaken',
  SECTION_NOT_IN_CLASS: 'errorSectionNotInClass',
  YEAR_NOT_ACTIVE: 'errorStudentYearNotActive',
  INACTIVE_SECTION: 'errorInactiveSection',
  NO_CURRENT_PLACEMENT: 'errorNoCurrentPlacement',
  NOT_FOUND: 'errorPromotionNotFound',
};

/** The fields a refusal can name. */
const FIELDS = new Set(['toAcademicYearId', 'toClassId', 'toSectionId', 'rollNumber']);

/** Who is promoted: one student from where they sit (STU-09), or a class or section of an Institution (PRM-01). */
export type PromotionScope = { student: Student; placement: Placement } | { institutionId: string };

/** What went through, as it is said: the section they went to is `null` when they completed the final class. */
interface Done extends Promoted {
  target: string | null;
}

/** Moves students to a class of a later year, or lets them complete the final class. */
export function PromoteDialog({ scope, onClose }: { scope: PromotionScope; onClose: () => void }) {
  const t = useWords();
  const one = 'student' in scope ? scope : null;
  const institutionId = 'student' in scope ? scope.student.institutionId : scope.institutionId;
  const years = useAcademicYears(institutionId);
  const options = useSectionOptions(institutionId);
  const save = usePromote();
  const attempt = useGuardedWrite();
  const keyForSend = useIdempotencyKey(save.error);
  // What the person has chosen; the rest follows from it.
  const [source, setSource] = useState<Partial<PromotionPlace>>({});
  const [picked, setPicked] = useState<Partial<PromotionPlace>>({});
  const [completes, setCompletes] = useState(false);
  const [keepRolls, setKeepRolls] = useState(true);
  const [rollNumber, setRollNumber] = useState(one?.placement.rollNumber ?? '');
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const { body, ...form } = useSchoolForm<HTMLDivElement>(save.error, PROMOTION_ERRORS);

  const yearList = years.data ?? [];
  const from: PromotionPlace = one
    ? {
        yearId: one.placement.academicYearId,
        classId: one.placement.classId,
        sectionId: one.placement.sectionId,
      }
    : {
        yearId: source.yearId ?? (yearList.find((year) => year.isCurrent) ?? yearList[0])?.id ?? '',
        classId: source.classId ?? options.classes[0]?.id ?? '',
        // '' is every section of the class.
        sectionId: source.sectionId ?? '',
      };
  const to = { ...likelyTarget(yearList, options.classes, from.yearId, from.classId), ...picked };
  const ready = years.data !== undefined && options.ready;
  const chosen =
    ready &&
    from.yearId !== '' &&
    from.classId !== '' &&
    (completes || (to.yearId !== '' && to.classId !== '' && to.sectionId !== ''));

  // Try again goes while the choices are read, and the keyboard stays in the dialog.
  const [panel, rescue] = useFocusIfLost<HTMLDivElement>();

  if (done) {
    return <PromotionDone done={done} student={one?.student} onClose={onClose} />;
  }

  /** Another source: its own next year and class are proposed again. */
  const fromAnother = (change: Partial<PromotionPlace>) => {
    setSource({ ...source, ...change });
    setPicked({});
    form.edit('toAcademicYearId', 'toClassId', 'toSectionId');
  };
  const pick = (change: Partial<PromotionPlace>, ...fields: string[]) => {
    setPicked({ ...picked, ...change });
    form.edit(...fields);
  };

  const send = () => {
    const target: PromotionTarget = completes
      ? { toAcademicYearId: null, toClassId: null, toSectionId: null }
      : { toAcademicYearId: to.yearId, toClassId: to.classId, toSectionId: to.sectionId };
    const targetName = options.sections.find((section) => section.id === to.sectionId)?.name ?? '';
    const roll = rollNumber.trim();
    // A roll number belongs to a new place: completing the final class has none.
    const newRoll = !completes && roll !== '' && roll !== one?.placement.rollNumber ? roll : undefined;
    const group: ClassPromotion = {
      institutionId,
      fromAcademicYearId: from.yearId,
      fromClassId: from.classId,
      fromSectionId: from.sectionId || null,
      ...target,
      keepRollNumbers: keepRolls,
    };
    attempt(
      (settled) =>
        save.mutate(
          one
            ? { id: one.student.id, promotion: { ...target, rollNumber: newRoll } }
            : // The dialog stays open while the choices change: other choices are another attempt.
              { group, key: keyForSend(JSON.stringify(group)) },
          settled,
        ),
      (result: unknown) => setDone({ ...(result as Promoted), target: completes ? null : targetName }),
    );
  };

  const yearOptions = (list: { id: string; name: string }[]) =>
    list.map((year) => ({ value: year.id, label: year.name }));
  const classOptions = options.classes.map((item) => ({ value: item.id, label: item.name }));
  const sectionOptions = (classId: string) =>
    sectionsOf(options.sections, classId).map((section) => ({ value: section.id, label: section.name }));
  const failed = (years.isError && !years.data) || options.error;

  return (
    <>
      <FormDialog
        title={one ? t('promotionTitleOne') : t('promotionTitleGroup')}
        submitLabel={t('promotionAction')}
        submitDisabled={!chosen}
        dismissLabel={t('cancel')}
        write={{ pending: save.isPending, error: null }}
        onClose={onClose}
        // One question before what is hard to take back: students who complete are deactivated, and a class goes
        // at once.
        onSubmit={() => (completes || !one ? setAsking(true) : send())}
      >
        {one ? (
          <p className="text-body wrap-anywhere">
            {[
              fullName(one.student),
              options.sections.find((section) => section.id === from.sectionId)?.name,
              t('studentsRoll', { roll: one.placement.rollNumber }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        ) : null}
        {/* Takes the keyboard only while there are no fields: a dialog that opens with them starts on the first. */}
        <div ref={panel} tabIndex={ready ? undefined : -1} className="rounded-md">
          {failed ? (
            <ReadFailed
              error={options.error ?? years.error}
              notFound={t('errorInstitutionNotFound')}
              onRetry={() =>
                void Promise.all([years.isError ? years.refetch() : null, options.retry()]).then(rescue)
              }
            />
          ) : !ready ? (
            <CardsSkeleton />
          ) : (
            <div ref={body} className="flex flex-col gap-4">
              {one ? null : (
                <Group title={t('promotionFrom')}>
                  <Select
                    ref={focusOnArrival}
                    label={t('studentYear')}
                    requiredMark
                    placeholder={t('choiceNone')}
                    value={from.yearId}
                    onChange={(event) => fromAnother({ yearId: event.target.value })}
                    options={yearOptions(yearList)}
                  />
                  <Select
                    label={t('studentClass')}
                    requiredMark
                    placeholder={t('choiceNone')}
                    value={from.classId}
                    onChange={(event) => fromAnother({ classId: event.target.value, sectionId: '' })}
                    options={classOptions}
                  />
                  <Select
                    label={t('studentSection')}
                    value={from.sectionId}
                    onChange={(event) => setSource({ ...source, sectionId: event.target.value })}
                    options={[
                      { value: '', label: t('promotionAllSections') },
                      ...sectionOptions(from.classId),
                    ]}
                  />
                </Group>
              )}
              <Group title={t('promotionTo')}>
                <Checkbox
                  // The first field where there is no class to move from.
                  ref={one ? focusOnArrival : undefined}
                  label={t('promotionCompletes')}
                  hint={t('promotionCompletesHelper')}
                  checked={completes}
                  onChange={(event) => setCompletes(event.target.checked)}
                />
                {completes ? null : (
                  <>
                    <Select
                      label={t('studentYear')}
                      requiredMark
                      placeholder={t('choiceNone')}
                      value={to.yearId}
                      error={form.errorOf('toAcademicYearId')}
                      onChange={(event) => pick({ yearId: event.target.value }, 'toAcademicYearId')}
                      options={yearOptions(laterYears(yearList, from.yearId))}
                    />
                    <Select
                      label={t('studentClass')}
                      requiredMark
                      placeholder={t('choiceNone')}
                      value={to.classId}
                      error={form.errorOf('toClassId')}
                      // Another class: no section of it is chosen yet.
                      onChange={(event) =>
                        pick({ classId: event.target.value, sectionId: '' }, 'toClassId', 'toSectionId')
                      }
                      options={classOptions}
                    />
                    <Select
                      label={t('studentSection')}
                      requiredMark
                      placeholder={t('choiceNone')}
                      value={to.sectionId}
                      error={form.errorOf('toSectionId')}
                      onChange={(event) => pick({ sectionId: event.target.value }, 'toSectionId')}
                      options={sectionOptions(to.classId)}
                    />
                    {one ? (
                      <TextField
                        label={t('studentRollNumber')}
                        hint={t('promotionRollNumberHelper')}
                        maxLength={20}
                        value={rollNumber}
                        error={form.errorOf('rollNumber')}
                        onChange={(event) => {
                          setRollNumber(event.target.value);
                          form.edit('rollNumber');
                        }}
                      />
                    ) : (
                      <Checkbox
                        label={t('promotionKeepRollNumbers')}
                        hint={t('promotionKeepRollNumbersHelper')}
                        checked={keepRolls}
                        onChange={(event) => setKeepRolls(event.target.checked)}
                      />
                    )}
                  </>
                )}
              </Group>
            </div>
          )}
        </div>
        <SaveRefused error={form.error} fields={FIELDS} words={PROMOTION_ERRORS} onBackToList={onClose} />
      </FormDialog>
      <ConfirmDialog
        open={asking}
        tone={completes ? 'danger' : 'primary'}
        title={
          completes
            ? t('promotionConfirmCompletesTitle')
            : t('promotionConfirmTitle', {
                target: options.sections.find((section) => section.id === to.sectionId)?.name ?? '',
              })
        }
        consequence={completes ? t('promotionConfirmCompletes') : t('promotionConfirmGroup')}
        confirmLabel={t('promotionAction')}
        cancelLabel={t('cancel')}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          send();
        }}
      />
    </>
  );
}

/** One half of the form, named so that its year, class and section are told apart from the other's. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-4">
      <legend className="mb-2 text-body font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

/** What the promotion did: who went where, who was left and why, and the second looks the server asked for. */
function PromotionDone({
  done,
  student,
  onClose,
}: {
  done: Done;
  /** The one promoted; none for a class. */
  student: Student | undefined;
  onClose: () => void;
}) {
  const t = useWords();
  const notes = [...skippedLines(t, done), ...warningLines(t, done.warnings)];
  return (
    <Dialog
      open
      onClose={onClose}
      title={student ? t('promotionTitleOne') : t('promotionTitleGroup')}
      description={headline(t, done, student)}
      footer={<Button onClick={onClose}>{t('promotionDoneAction')}</Button>}
    >
      {notes.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {notes.map((note) => (
            <li key={note} className="text-body wrap-anywhere">
              {note}
            </li>
          ))}
        </ul>
      ) : null}
    </Dialog>
  );
}

function headline(t: Translate, { target, result }: Done, student: Student | undefined): string {
  const count = result.promotedCount;
  if (student) {
    const name = fullName(student);
    return target === null
      ? t('promotionDoneOneCompleted', { name })
      : t('promotionDoneOne', { name, target });
  }
  return target === null
    ? t('promotionDoneCompleted', { count })
    : t('promotionDoneGroup', { count, target });
}

/** A sentence for each reason students were left where they were. */
function skippedLines(t: Translate, { result }: Done): string[] {
  const left = (reason: string) => result.skipped.filter((skip) => skip.reason === reason).length;
  const notInSource = left('NOT_IN_SOURCE');
  const alreadyEnrolled = left('ALREADY_ENROLLED');
  return [
    ...(notInSource > 0 ? [t('promotionSkippedNotInSource', { count: notInSource })] : []),
    ...(alreadyEnrolled > 0 ? [t('promotionSkippedAlreadyEnrolled', { count: alreadyEnrolled })] : []),
  ];
}
