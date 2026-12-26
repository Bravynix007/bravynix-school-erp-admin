import type { AiSettingsBody, AiUsageRow } from './types';

/** The settings dialog's fields as typed (PLT-47). */
export interface CapForm {
  enabled: boolean;
  /** The platform default applies: the API gets `null`. */
  useDefault: boolean;
  /** Digits and any decimal point; used when `useDefault` is off. */
  cap: string;
}

export const MAX_CAP = 1_000_000;

/**
 * What stays of a number typed or pasted: its digits and decimal point. The point is kept so that "2500.00" is never
 * read as 250000.
 */
export const typedNumber = (text: string) => text.replace(/[^\d.]/g, '');

export function capFormOf(row: AiUsageRow): CapForm {
  return {
    enabled: row.aiEnabled,
    useDefault: row.monthlyQuestionCap === null,
    cap: row.monthlyQuestionCap === null ? '' : String(row.monthlyQuestionCap),
  };
}

/** What can be checked before the call; keys are the API's field names. */
export function capErrors(form: CapForm): Record<string, string> {
  if (form.useDefault) return {};
  if (form.cap === '') return { monthlyQuestionCap: 'Enter the number of questions a month.' };
  if (!Number.isInteger(Number(form.cap)))
    return { monthlyQuestionCap: 'Enter a whole number of questions.' };
  if (Number(form.cap) > MAX_CAP) {
    return { monthlyQuestionCap: `Use at most ${MAX_CAP.toLocaleString('en-IN')} questions a month.` };
  }
  return {};
}

/** Only what changed, with the `version` the row was read at; `null` is a change back to the platform default. */
export function settingsBody(row: AiUsageRow, form: CapForm): AiSettingsBody {
  const cap = form.useDefault ? null : Number(form.cap);
  return {
    version: row.version,
    ...(form.enabled === row.aiEnabled ? {} : { aiEnabled: form.enabled }),
    ...(cap === row.monthlyQuestionCap ? {} : { monthlyQuestionCap: cap }),
  };
}

/** Whether the form changes anything: the API writes nothing for a change that leaves both settings as they are. */
export function isChanged(row: AiUsageRow, form: CapForm): boolean {
  const body = settingsBody(row, form);
  return 'aiEnabled' in body || 'monthlyQuestionCap' in body;
}
