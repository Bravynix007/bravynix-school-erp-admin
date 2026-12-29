import { formProblems } from '@/lib/api/field-errors';
import type { Translate } from '@/words/words';
import type { ReceiptChoice, ReceiptSettings } from './types';

/**
 * A number a receipt can print (FEE-17): 6 to 20 characters of digits, spaces, brackets and hyphens, begun by `+`, `(`
 * or a digit.
 */
const PRINTED_PHONE = /^[+(]?\d[\d ()-]{4,17}\d$/;

/** What the form holds, as switched and typed. */
export interface ReceiptFields {
  showLogo: boolean;
  showAddress: boolean;
  address: string;
  showPhone: boolean;
  phone: string;
}

/** The form over what is stored: a line with no text of its own shows the profile's. */
export const fieldsOf = (settings: ReceiptSettings): ReceiptFields => ({
  showLogo: settings.showLogo,
  showAddress: settings.showAddress,
  address: settings.address ?? settings.profile.address ?? '',
  showPhone: settings.showPhone,
  phone: settings.phone ?? settings.profile.phone ?? '',
});

/**
 * What is sent. A line that is empty or the same as the profile's is not a text of its own, so it follows the profile.
 * A line that is switched off is not on the screen, so what was saved for it stays.
 */
export function choiceOf(fields: ReceiptFields, settings: ReceiptSettings): ReceiptChoice {
  const own = (typed: string, profile: string | null) => {
    const text = typed.trim();
    return !text || text === profile ? null : text;
  };
  return {
    showLogo: fields.showLogo,
    showAddress: fields.showAddress,
    address: fields.showAddress ? own(fields.address, settings.profile.address) : settings.address,
    showPhone: fields.showPhone,
    phone: fields.showPhone ? own(fields.phone, settings.profile.phone) : settings.phone,
  };
}

/** Only a number typed here is checked: the profile's own is the server's to judge. */
export function choiceProblems(t: Translate, fields: ReceiptFields, choice: ReceiptChoice) {
  return formProblems({
    phone:
      fields.showPhone &&
      choice.phone !== null &&
      !PRINTED_PHONE.test(choice.phone) &&
      t('errorFeeReceiptPhone'),
  });
}
