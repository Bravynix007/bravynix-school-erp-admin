'use client';

import type { Route } from 'next';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { DateField } from '@/components/ui/date-field';
import { FieldGroup } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api/api-error';
import { todayIst } from '@/lib/format/date';
import { halfTypedDates } from '@/lib/dom/half-typed';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useWords } from '@/words/words';
import type { ClassChoice } from '../classes/types';
import { FormEnd } from '../form-end';
import { usePhotoUpload } from '../form-photo';
import { FormSection } from '../form-section';
import type { InstitutionSummary } from '../institutions/types';
import { useSchoolForm } from '../use-school-form';
import { eventFieldWords, EVENT_WRITE_ERRORS } from './errors';
import { EventPictureField } from './event-picture-field';
import { EventScopeFields } from './event-scope-fields';
import { AUDIENCE_WORDS, AUDIENCES, HOLIDAY_TYPE_WORDS, HOLIDAY_TYPES } from './event-text';
import {
  classTicksGone,
  eventDayRange,
  eventFields,
  eventProblems,
  eventValues,
  MAX_DESCRIPTION,
  MAX_DURATION,
  MAX_TITLE,
  MAX_VENUE,
  offeredInstitution,
  type EventValues,
} from './event-values';
import type { Audience, EventFields, EventPlace, HolidayType, SchoolEvent } from './types';

/** FIL-01 purpose 10, the picture of an event (API design 15.2). */
const EVENT_IMAGE = 10;

/** Adds an event, or changes `existing` (EVT-02, EVT-04). */
export function EventForm({
  existing,
  owner,
  institutions,
  classes,
  saving,
  error: saveError,
  onSave,
  onReload,
  cancelHref,
}: {
  existing?: SchoolEvent;
  /** Only an Owner adds an event for the whole Society. */
  owner: boolean;
  /** The ones a new event, or a picture of one of the whole Society, can be for. */
  institutions: InstitutionSummary[];
  /** The classes a holiday for students can be limited to. */
  classes: ClassChoice[];
  saving: boolean;
  /** The last save that failed. */
  error: unknown;
  /** `place` is for a new event: one that is changed keeps its own. */
  onSave: (fields: EventFields, place: EventPlace) => void;
  /** Starts the form again from what is stored, after someone else saved first. */
  onReload?: () => void;
  cancelHref: Route;
}) {
  const t = useWords();
  const [today] = useState(() => todayIst());
  const [values, setValues] = useState(() => eventValues(existing, today, owner ? 1 : 2));
  // Counts the times the end was moved by the start, as a date field keeps its own text once shown.
  const [endMoved, setEndMoved] = useState(0);
  const { body, ...form } = useSchoolForm<HTMLFormElement>(saveError, eventFieldWords);
  const days = eventDayRange(existing, today);
  const institutionId = offeredInstitution(institutions, values.institutionId);

  /** Whose Institution a picture is sent for: the event's own, any for one of the whole Society, else the chosen. */
  const pictureFor = (next: EventValues) =>
    existing?.institutionId ??
    (existing || next.scope === 1
      ? (institutions[0]?.id ?? '')
      : offeredInstitution(institutions, next.institutionId));
  const sendFor = pictureFor(values);
  const upload = usePhotoUpload(EVENT_IMAGE, sendFor);

  const change = (patch: Partial<EventValues>, ...fields: string[]) => {
    setValues((held) => ({ ...held, ...patch }));
    form.edit(...fields);
  };

  /** A picture sent for one Institution is not valid for another, so it is let go when the Institution changes. */
  const place = (patch: Partial<Pick<EventValues, 'scope' | 'institutionId'>>) => {
    const moved = pictureFor({ ...values, ...patch }) !== sendFor;
    if (moved) upload.reset();
    change({ ...patch, ...(moved && { picture: null }) }, 'institutionId', 'imageFileId');
  };

  const changeStart = (startDate: string) => {
    // An end that falls before a later start moves with it.
    const past = startDate > values.endDate && values.endDate !== '';
    if (past) setEndMoved((times) => times + 1);
    change({ startDate, ...(past && { endDate: startDate }) }, 'startDate', 'endDate');
  };

  const ticksGone = classTicksGone(values, classes, existing);

  // A class that a new read takes out of the list may have had the keyboard, as the first one refused does.
  const [classList, keepInClasses] = useFocusIfLost<HTMLDivElement>();
  const listed = useRef(classes);
  useEffect(() => {
    if (listed.current.some((was) => !classes.some((choice) => choice.id === was.id))) keepInClasses();
    listed.current = classes;
  }, [classes, keepInClasses]);

  const tickClass = (id: string, on: boolean, field: string) => {
    // Ticks of classes no longer offered go once the classes are chosen again.
    const classIds = new Set(ticksGone ? [] : values.classIds);
    if (on) classIds.add(id);
    else classIds.delete(id);
    change({ classIds }, field);
  };

  function submit(event: FormEvent) {
    event.preventDefault();
    // A picture on its way has no ID yet.
    if (saving || upload.isPending) return;
    const problems = eventProblems(t, values, {
      institutionId: !existing && values.scope === 2 ? institutionId : null,
      days,
      halves: halfTypedDates(body.current, t('webDateIncomplete')),
      ticksGone,
    });
    if (!form.accept(problems)) return;
    onSave(
      eventFields(values, classes, existing),
      values.scope === 2 ? { scope: 2, institutionId } : { scope: 1 },
    );
  }

  // A refusal of one class names its place in the list.
  const classesField =
    (form.error instanceof ApiError &&
      form.error.fieldErrors.find((one) => one.field.startsWith('holidayPredefinedClassIds'))?.field) ||
    'holidayPredefinedClassIds';
  const forError = form.errorOf('holidayForStudents') ?? form.errorOf('holidayForStaff');
  const classesError = form.errorOf(classesField);
  const shown = new Set([
    'title',
    'startDate',
    'endDate',
    'durationLabel',
    'description',
    'venue',
    'imageFileId',
    ...(!existing && values.scope === 2 ? ['institutionId'] : []),
    ...(values.isHoliday ? ['holidayType', 'holidayForStudents', 'holidayForStaff'] : []),
    ...(values.isHoliday && values.forStudents ? [classesField] : []),
  ]);

  return (
    <form ref={body} noValidate onSubmit={submit} className="flex max-w-3xl flex-col gap-4">
      <FormSection>
        <TextField
          label={t('eventFieldTitle')}
          requiredMark
          maxLength={MAX_TITLE}
          className="sm:col-span-2"
          value={values.title}
          error={form.errorOf('title')}
          onChange={(event) => change({ title: event.target.value }, 'title')}
        />
        <DateField
          label={t('eventFieldStart')}
          name="startDate"
          requiredMark
          value={values.startDate}
          min={days.min}
          max={days.max}
          error={form.errorOf('startDate')}
          onChange={(event) => changeStart(event.target.value)}
        />
        <DateField
          key={endMoved}
          label={t('eventFieldEnd')}
          name="endDate"
          requiredMark
          value={values.endDate}
          min={days.min}
          max={days.max}
          error={form.errorOf('endDate')}
          onChange={(event) => change({ endDate: event.target.value }, 'endDate')}
        />
        <TextField
          label={t('eventFieldDuration')}
          hint={t('eventFieldDurationHint')}
          requiredMark
          maxLength={MAX_DURATION}
          value={values.durationLabel}
          error={form.errorOf('durationLabel')}
          onChange={(event) => change({ durationLabel: event.target.value }, 'durationLabel')}
        />
        <TextField
          label={t('eventFieldVenue')}
          maxLength={MAX_VENUE}
          value={values.venue}
          error={form.errorOf('venue')}
          onChange={(event) => change({ venue: event.target.value }, 'venue')}
        />
        <Textarea
          label={t('eventFieldDescription')}
          rows={4}
          maxLength={MAX_DESCRIPTION}
          className="sm:col-span-2"
          value={values.description}
          error={form.errorOf('description')}
          onChange={(event) => change({ description: event.target.value }, 'description')}
        />
      </FormSection>

      <FormSection>
        <Select
          label={t('eventAudience')}
          value={String(values.audience)}
          options={AUDIENCES.map((one) => ({ value: String(one), label: t(AUDIENCE_WORDS[one]) }))}
          onChange={(event) => change({ audience: Number(event.target.value) as Audience })}
        />
        {existing ? null : (
          <EventScopeFields
            scope={values.scope}
            onScope={owner ? (scope) => place({ scope }) : undefined}
            institutions={institutions}
            institutionId={institutionId}
            onInstitution={(id) => place({ institutionId: id })}
            error={form.errorOf('institutionId')}
          />
        )}
      </FormSection>

      <FormSection>
        <EventPictureField
          preset={values.presetImageCode}
          picture={values.picture}
          upload={upload}
          canSend={sendFor !== ''}
          error={form.errorOf('imageFileId')}
          onPreset={(presetImageCode) => {
            // A preset takes the place of a picture of one's own, one on its way included.
            if (presetImageCode) upload.reset();
            change({ presetImageCode, ...(presetImageCode && { picture: null }) }, 'imageFileId');
          }}
          onPicture={(picture) => {
            upload.reset();
            change({ picture, ...(picture && { presetImageCode: '' }) }, 'imageFileId');
          }}
        />
      </FormSection>

      <FormSection>
        <Checkbox
          label={t('eventIsHoliday')}
          hint={t('eventIsHolidayHelper')}
          className="sm:col-span-2"
          checked={values.isHoliday}
          onChange={(event) => change({ isHoliday: event.target.checked })}
        />
        {values.isHoliday ? (
          <>
            <Select
              label={t('eventHolidayType')}
              requiredMark
              placeholder={t('staffTeachingChoose')}
              value={values.holidayType === null ? '' : String(values.holidayType)}
              error={form.errorOf('holidayType')}
              options={HOLIDAY_TYPES.map((one) => ({
                value: String(one),
                label: t(HOLIDAY_TYPE_WORDS[one]),
              }))}
              onChange={(event) =>
                change({ holidayType: Number(event.target.value) as HolidayType }, 'holidayType')
              }
            />
            <div className="sm:col-span-2">
              <FieldGroup label={t('eventHolidayFor')} error={forError}>
                {(describedBy) => (
                  <div className="flex flex-wrap gap-x-6">
                    <Checkbox
                      label={t('eventHolidayForStudents')}
                      aria-invalid={forError ? true : undefined}
                      aria-describedby={describedBy}
                      checked={values.forStudents}
                      onChange={(event) =>
                        change(
                          // With no class left to tick, this is how the classes are chosen again.
                          { forStudents: event.target.checked, ...(ticksGone && { classIds: new Set() }) },
                          'holidayForStudents',
                          'holidayForStaff',
                          ...(ticksGone ? [classesField] : []),
                        )
                      }
                    />
                    <Checkbox
                      label={t('eventHolidayForStaff')}
                      checked={values.forStaff}
                      onChange={(event) =>
                        change({ forStaff: event.target.checked }, 'holidayForStudents', 'holidayForStaff')
                      }
                    />
                  </div>
                )}
              </FieldGroup>
            </div>
            {values.forStudents ? (
              <div className="sm:col-span-2">
                <FieldGroup
                  label={t('eventHolidayClasses')}
                  hint={t('eventHolidayClassesHelper')}
                  error={classesError}
                >
                  {(describedBy) => (
                    <div ref={classList} tabIndex={-1} className="grid gap-x-6 rounded-md sm:grid-cols-3">
                      {classes.map((choice, index) => (
                        <Checkbox
                          key={choice.id}
                          label={choice.name}
                          aria-invalid={index === 0 && classesError ? true : undefined}
                          aria-describedby={index === 0 ? describedBy : undefined}
                          checked={values.classIds.has(choice.id)}
                          onChange={(event) => tickClass(choice.id, event.target.checked, classesField)}
                        />
                      ))}
                    </div>
                  )}
                </FieldGroup>
              </div>
            ) : null}
          </>
        ) : null}
      </FormSection>

      <FormEnd
        error={form.error}
        shown={shown}
        words={EVENT_WRITE_ERRORS}
        onReload={onReload}
        cancelHref={cancelHref}
        saving={saving}
        notReady={upload.isPending}
      />
    </form>
  );
}
