import { api, type ApiClient } from '@/lib/api/client';
import type { ReceiptChoice, ReceiptSettings } from './types';

/** FEE-16 to FEE-18. */
export function createFeeReceiptApi(client: ApiClient = api) {
  const of = (institutionId: string) => `institutions/${encodeURIComponent(institutionId)}/fee-receipt`;
  return {
    get: (institutionId: string) => client.data<ReceiptSettings>(of(institutionId)),
    /** `version` is the one read. */
    save: (institutionId: string, choice: ReceiptChoice, version: number) =>
      client.data<ReceiptSettings>(of(institutionId), { method: 'PUT', body: { ...choice, version } }),
    /** The PDF of a sample payment with this choice, saved or not. Nothing is written. */
    preview: (institutionId: string, choice: ReceiptChoice) =>
      client.file(`${of(institutionId)}/preview`, { method: 'POST', body: choice }),
  };
}

export const feeReceiptApi = createFeeReceiptApi();
