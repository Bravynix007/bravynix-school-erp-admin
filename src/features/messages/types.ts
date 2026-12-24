import type { Actor } from '@/lib/api/envelope';

/** Who a message to every school is for (API design 10.4k): 1 Society Owners, 2 all staff, 3 everyone. */
export type AudienceType = 1 | 2 | 3;

export interface SendMessageBody {
  audienceType: AudienceType;
  title: string;
  body: string;
}

export interface SentMessage {
  id: string;
  recipientCount: number;
}

/** A message as PLT-56 lists it. */
export interface Message {
  id: string;
  audienceType: AudienceType;
  title: string;
  body: string;
  recipientCount: number;
  createdBy: Actor;
  createdAt: string;
}
