/** A notice in the person's inbox (NTF-01, API design 10.4h). */
export interface Notice {
  id: string;
  createdAt: string;
  /** What it is about (DDD 9.8): 1 to 10 can be switched off; 0 is the account. */
  category: number;
  title: string;
  body: string;
  senderDisplayName: string | null;
  isRead: boolean;
}

/** One page of a tab, newest first, read by cursor (API design 13.1). */
export interface NoticePage {
  items: Notice[];
  /** Null on the last page. */
  nextCursor: string | null;
}

/** Whether a category sends an alert to the person's phones (ME-05, ME-06). */
export interface PushSetting {
  category: number;
  pushEnabled: boolean;
}
