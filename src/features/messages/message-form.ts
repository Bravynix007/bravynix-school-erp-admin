import type { AudienceType, SendMessageBody } from './types';

export const TITLE_MAX = 100;
export const BODY_MAX = 1000;

/** Each audience as the console names it: in the picker, in the list and in the confirmation. */
export const AUDIENCES: Record<AudienceType, { option: string; short: string; goesTo: string }> = {
  1: { option: 'Society Owners only', short: 'Owners', goesTo: 'the Society Owners' },
  2: {
    option: 'All staff: Owners, Admins, teachers and staff',
    short: 'All staff',
    goesTo: 'the Owners, Admins, teachers and staff',
  },
  3: { option: 'Everyone, parents included', short: 'Everyone', goesTo: 'everyone, parents included,' },
};

export interface MessageForm {
  /** Empty until chosen, so nothing goes to everyone by default. */
  audience: '' | '1' | '2' | '3';
  title: string;
  body: string;
}

export const emptyMessageForm: MessageForm = { audience: '', title: '', body: '' };

export function messageFormErrors(form: MessageForm): Partial<Record<keyof MessageForm, string>> {
  return {
    ...(form.audience === '' ? { audience: 'Choose who gets it.' } : {}),
    ...(form.title.trim() === '' ? { title: 'Write a title.' } : {}),
    ...(form.body.trim() === '' ? { body: 'Write the message.' } : {}),
  };
}

/** The request of a form that has no errors. */
export function messageBody(form: MessageForm): SendMessageBody {
  return {
    audienceType: Number(form.audience) as AudienceType,
    title: form.title.trim(),
    body: form.body.trim(),
  };
}
