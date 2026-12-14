/** A person the API names beside a report. */
export interface PersonRef {
  id: string;
  displayName: string;
}

/** PLT-34 (API design 10.28): a report with its Society and Institution named, never with the chat copy. */
export interface AiReport {
  id: string;
  createdAt: string;
  version: number;
  institution: { id: string; name: string };
  society: { id: string; name: string };
  studentId: string;
  reporter: PersonRef | null;
  /** 1 Wrong answer, 2 Suspicious or unsafe, 3 Other. */
  reason: number;
  comment: string | null;
  /** The answer that was reported; `null` once the report is resolved. */
  reportedAnswer: string | null;
  /** 1 New, 2 In review, 3 Resolved. */
  reportStatus: number;
  resolutionNote: string | null;
  statusChangedAt: string | null;
  statusChangedBy: PersonRef | null;
  chatPurgedAt: string | null;
}

export interface ChatLine {
  id: string;
  sender: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

/** PLT-35 and the answer of PLT-36: the report with the day's chat up to the answer, `null` once resolved. */
export interface AiReportDetail extends AiReport {
  chatCopy: ChatLine[] | null;
}

export interface AiReportQuery {
  /** 1 New, 2 In review, 3 Resolved; absent for all. */
  reportStatus?: number;
  societyId?: string;
  institutionId?: string;
  limit: number;
}

export interface AiReportPage {
  items: AiReport[];
  nextCursor: string | null;
}

/** PLT-36 body: In review needs no note; Resolved needs one. */
export interface ChangeStatusBody {
  version: number;
  reportStatus: 2 | 3;
  resolutionNote?: string;
}
