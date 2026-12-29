import { formProblems } from '@/lib/api/field-errors';
import { addDays, formatSchoolDate } from '@/lib/format/date';
import type { Translate } from '@/words/words';
import type { ClassChoice } from '../classes/types';
import type { Audience, EventFields, EventScope, HolidayType, SchoolEvent } from './types';

/** The longest each text an event holds can be (API design 10.26). */
export const MAX_TITLE = 150;
export const MAX_DURATION = 50;
export const MAX_DESCRIPTION = 2000;
export const MAX_VENUE = 200;

/** What the form of an event holds. */
export interface EventValues {
  title: string;
  startDate: string;
  endDate: string;
  durationLabel: string;
  description: string;
  venue: string;
  audience: Audience;
  /** '' for none. */
  presetImageCode: string;
  /** The event's own picture: the one it has, or one sent for this form. Never together with a preset. */
  picture: { id: string; url: string } | null;
  isHoliday: boolean;
  holidayType: HolidayType | null;
  forStudents: boolean;
  forStaff: boolean;
  classIds: ReadonlySet<string>;
  /** Where a new event belongs; one that is being changed keeps its own. */
  scope: EventScope;
  institutionId: string;
}

/** A new event starts and ends today. */
export function eventValues(
  existing: SchoolEvent | undefined,
  today: string,
  scope: EventScope,
): EventValues {
  return {
    title: existing?.title ?? '',
    startDate: existing?.startDate ?? today,
    endDate: existing?.endDate ?? today,
    durationLabel: existing?.durationLabel ?? '',
    description: existing?.description ?? '',
    venue: existing?.venue ?? '',
    audience: existing?.audience ?? 1,
    presetImageCode: existing?.presetImageCode ?? '',
    picture: existing?.image ?? null,
    isHoliday: existing?.isHoliday ?? false,
    holidayType: existing?.holidayType ?? null,
    forStudents: existing?.holidayForStudents ?? false,
    forStaff: existing?.holidayForStaff ?? false,
    classIds: new Set(existing?.holidayPredefinedClassIds),
    scope: existing?.scope ?? scope,
    institutionId: '',
  };
}

/** The days an event can be given: a year back to two years ahead, and never less than the days it has. */
export function eventDayRange(existing: SchoolEvent | undefined, today: string) {
  const first = addDays(today, -365);
  const last = addDays(today, 2 * 365);
  return {
    min: existing && existing.startDate < first ? existing.startDate : first,
    max: existing && existing.endDate > last ? existing.endDate : last,
  };
}

/**
 * Whether every class ticked has stopped being offered, one of them ticked in this form: sent like that, a holiday for
 * a few classes would be every class's. Classes that are only stored do not count, as they are left where they are.
 */
export function classTicksGone(values: EventValues, classes: ClassChoice[], existing?: SchoolEvent): boolean {
  const offered = new Set(classes.map((choice) => choice.id));
  const stored = new Set(existing?.holidayPredefinedClassIds);
  const ticked = [...values.classIds];
  return !ticked.some((id) => offered.has(id)) && ticked.some((id) => !stored.has(id));
}

/** What is wrong before anything is sent, `halves` being the dates only partly typed. */
export function eventProblems(
  t: Translate,
  values: EventValues,
  {
    institutionId,
    days,
    halves,
    ticksGone,
  }: {
    /** The Institution of a new event of one, '' while none is chosen; null where none is to be chosen. */
    institutionId: string | null;
    days: { min: string; max: string };
    halves: Record<string, string>;
    /** As `classTicksGone` has it. */
    ticksGone: boolean;
  },
) {
  const required = t('errorFieldRequired');
  const day = (value: string) =>
    (!value && t('chooseDate')) ||
    ((value < days.min || value > days.max) &&
      t('webDateOutOfRange', { from: formatSchoolDate(days.min), to: formatSchoolDate(days.max) }));
  const startDate = halves.startDate ?? day(values.startDate);
  return formProblems({
    title: !values.title.trim() && required,
    startDate,
    endDate:
      halves.endDate ??
      (day(values.endDate) ||
        (!startDate && values.endDate < values.startDate && t('errorEventEndBeforeStart'))),
    durationLabel: !values.durationLabel.trim() && required,
    institutionId: institutionId === '' && required,
    holidayType: values.isHoliday && values.holidayType === null && required,
    holidayForStudents:
      values.isHoliday && !values.forStudents && !values.forStaff && t('errorEventHolidayWho'),
    holidayPredefinedClassIds:
      values.isHoliday && values.forStudents && ticksGone && t('errorReferenceInactive'),
  });
}

/**
 * The body of EVT-02 and EVT-04. A holiday that is switched off is cleared whole, and only the classes the form offers
 * are sent, in its order. A change to a holiday of `existing` for students whose classes were not touched leaves them
 * out: one the form no longer offers would else be dropped unseen, and with none left the holiday is every class's.
 */
export function eventFields(
  values: EventValues,
  classes: ClassChoice[],
  existing?: SchoolEvent,
): EventFields {
  const forStudents = values.isHoliday && values.forStudents;
  const untouched =
    forStudents &&
    existing?.holidayForStudents === true &&
    existing.holidayPredefinedClassIds.length === values.classIds.size &&
    existing.holidayPredefinedClassIds.every((id) => values.classIds.has(id));
  const chosen = forStudents
    ? classes.filter((choice) => values.classIds.has(choice.id)).map((choice) => choice.id)
    : [];
  return {
    title: values.title.trim(),
    startDate: values.startDate,
    endDate: values.endDate,
    durationLabel: values.durationLabel.trim(),
    description: values.description.trim() || null,
    venue: values.venue.trim() || null,
    audience: values.audience,
    presetImageCode: values.presetImageCode || null,
    imageFileId: values.picture?.id ?? null,
    isHoliday: values.isHoliday,
    holidayType: values.isHoliday ? values.holidayType : null,
    holidayForStudents: forStudents,
    holidayForStaff: values.isHoliday && values.forStaff,
    ...(!untouched && { holidayPredefinedClassIds: chosen }),
  };
}

/** The Institution chosen if it is offered, else the only one there is, else ''. */
export function offeredInstitution(institutions: { id: string }[], chosen: string): string {
  if (institutions.some((one) => one.id === chosen)) return chosen;
  return institutions.length === 1 ? institutions[0]!.id : '';
}
