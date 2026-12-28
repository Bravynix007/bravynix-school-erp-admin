import type { WordLanguage } from '@/words/language';

/** A school day `YYYY-MM-DD` in the page's language; no time zone shifts it. */
export function formatDay(day: string, language: WordLanguage, options: Intl.DateTimeFormatOptions): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  return new Intl.DateTimeFormat(language === 'en' ? 'en-IN' : language, {
    ...options,
    timeZone: 'UTC',
  }).format(date);
}

/** 45 for 45.0, 45.5 for 45.5: a mark or a percentage as short text. */
export function figure(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** "7 A" from a class and its section; either may be unknown. */
export function classSection(className: string | null, sectionName: string | null): string {
  return [className, sectionName].filter(Boolean).join(' ');
}

const istClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** The minute of the school's day (IST), 0 to 1439. */
export function schoolMinute(now: Date): number {
  return minuteOf(istClock.format(now));
}

/** `HH:mm` as the minute of the day. */
export function minuteOf(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}
