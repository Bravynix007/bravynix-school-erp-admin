import {
  IconBallFootball,
  IconBeach,
  IconBuildingCarousel,
  IconBus,
  IconCalendarEvent,
  IconConfetti,
  IconFlask,
  IconHeartHandshake,
  IconMasksTheater,
  IconUsersGroup,
  IconWriting,
  type Icon,
} from '@tabler/icons-react';
import { formatSchoolDate } from '@/lib/format/date';
import type { Translate, WordKey } from '@/words/words';
import type { Audience, EventScope, HolidayType, SchoolEvent } from './types';

export const AUDIENCES: readonly Audience[] = [1, 2, 3];
export const EVENT_SCOPES: readonly EventScope[] = [1, 2];
export const HOLIDAY_TYPES: readonly HolidayType[] = [1, 2, 3, 4];

export const AUDIENCE_WORDS: Record<Audience, WordKey> = {
  1: 'eventAudienceEveryone',
  2: 'eventAudienceStudents',
  3: 'eventAudienceStaff',
};

export const SCOPE_WORDS: Record<EventScope, WordKey> = {
  1: 'eventScopeSociety',
  2: 'eventScopeInstitution',
};

export const HOLIDAY_TYPE_WORDS: Record<HolidayType, WordKey> = {
  1: 'eventHolidayPublic',
  2: 'eventHolidayVacation',
  3: 'eventHolidayEvent',
  4: 'eventHolidayOptional',
};

/** The pictures an event can be given without uploading one, by the code the server takes. */
const PRESET_ICONS: Record<string, Icon> = {
  assembly: IconUsersGroup,
  celebration: IconConfetti,
  cultural: IconMasksTheater,
  exam: IconWriting,
  festival: IconBuildingCarousel,
  holiday: IconBeach,
  meeting: IconHeartHandshake,
  science: IconFlask,
  sports: IconBallFootball,
  trip: IconBus,
};

export const PRESET_CODES: readonly string[] = Object.keys(PRESET_ICONS);

export const PRESET_WORDS: Record<string, WordKey> = {
  assembly: 'eventPictureAssembly',
  celebration: 'eventPictureCelebration',
  cultural: 'eventPictureCultural',
  exam: 'eventPictureExam',
  festival: 'eventPictureFestival',
  holiday: 'eventPictureHoliday',
  meeting: 'eventPictureMeeting',
  science: 'eventPictureScience',
  sports: 'eventPictureSports',
  trip: 'eventPictureTrip',
};

/** The picture of an event that has none of its own: the preset it was given, else a calendar. */
export function eventIcon(event: Pick<SchoolEvent, 'presetImageCode' | 'isHoliday'>): Icon {
  return PRESET_ICONS[event.presetImageCode ?? ''] ?? (event.isHoliday ? IconBeach : IconCalendarEvent);
}

/** "17-11-2026", or "17-11-2026 to 19-11-2026" for an event of several days. */
export function eventDays(t: Translate, { startDate, endDate }: SchoolEvent): string {
  const start = formatSchoolDate(startDate);
  return startDate === endDate
    ? t('eventOneDay', { date: start })
    : t('eventDays', { start, end: formatSchoolDate(endDate) });
}
