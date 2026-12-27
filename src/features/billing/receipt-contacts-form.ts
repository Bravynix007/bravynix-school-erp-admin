import type { ReceiptContacts, SetReceiptContactsBody } from './types';

export const EMAIL_MAX = 254;
export const ADDRESS_MAX = 200;

/** What the server prints: digits, spaces, brackets and hyphens, begun by `+`, `(` or a digit (API design 10.22c). */
const PHONE = /^[+(]?\d[\d ()-]{4,17}\d$/;

export interface ContactsForm {
  email: string;
  phone: string;
  address: string;
}

export function contactsFormOf(contacts: ReceiptContacts): ContactsForm {
  return { email: contacts.email, phone: contacts.phone ?? '', address: contacts.address ?? '' };
}

/** The request of a form: an empty phone or address prints none. */
export function contactsBody(contacts: ReceiptContacts, form: ContactsForm): SetReceiptContactsBody {
  return {
    version: contacts.version,
    email: form.email.trim(),
    phone: form.phone.trim() || null,
    address: form.address.trim() || null,
  };
}

export function contactsFormErrors(form: ContactsForm): Partial<Record<keyof ContactsForm, string>> {
  const errors: Partial<Record<keyof ContactsForm, string>> = {};
  const email = form.email.trim();
  const phone = form.phone.trim();
  if (email === '') errors.email = 'Add the email the receipt prints.';
  // The receipt's fonts draw the part before the @ only in Latin letters.
  else if (!/^[\x21-\x7e]+@[^\s@]+\.[^\s@]+$/.test(email))
    errors.email = 'Write an email like name@example.com.';
  if (phone !== '' && !PHONE.test(phone)) {
    errors.phone = 'Use 6 to 20 digits, with spaces, brackets, hyphens or a leading +.';
  }
  return errors;
}

export function contactsChanged(contacts: ReceiptContacts, body: SetReceiptContactsBody): boolean {
  return body.email !== contacts.email || body.phone !== contacts.phone || body.address !== contacts.address;
}
