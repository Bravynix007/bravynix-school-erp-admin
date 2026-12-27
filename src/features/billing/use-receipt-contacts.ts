'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { duesApi } from './dues-api';
import type { SetReceiptContactsBody } from './types';

/**
 * PLT-74, read afresh each time the form opens and not again while it is open, so nothing replaces what is being
 * typed; Reload asks for it.
 */
export function useReceiptContacts() {
  return useQuery({
    queryKey: ['receipt-contacts'],
    queryFn: () => duesApi.receiptContacts(),
    gcTime: 0,
    staleTime: Infinity,
    refetchOnReconnect: false,
  });
}

/** PLT-75 */
export function useSetReceiptContacts() {
  return useMutation({ mutationFn: (body: SetReceiptContactsBody) => duesApi.setReceiptContacts(body) });
}
