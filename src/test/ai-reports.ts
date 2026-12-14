import type { AiReport, AiReportDetail, ChatLine } from '@/features/ai-reports/types';

/** A report as PLT-34 sends it. */
export function report(patch: Partial<AiReport> = {}): AiReport {
  return {
    id: 'r1',
    createdAt: '2026-12-14T06:30:00.000Z',
    version: 1,
    institution: { id: 'i1', name: 'Sri Vidya High School' },
    society: { id: 's1', name: 'Sri Vidya Educational Society' },
    studentId: 'st1',
    reporter: { id: 'u1', displayName: 'Meera Iyer' },
    reason: 1,
    comment: null,
    reportedAnswer: 'The capital of France is Berlin.',
    reportStatus: 1,
    resolutionNote: null,
    statusChangedAt: null,
    statusChangedBy: null,
    chatPurgedAt: null,
    ...patch,
  };
}

export const chat = (): ChatLine[] => [
  {
    id: 'm1',
    sender: 'user',
    content: 'What is the capital of France?',
    createdAt: '2026-12-14T06:29:00.000Z',
  },
  {
    id: 'm2',
    sender: 'assistant',
    content: 'The capital of France is Berlin.',
    createdAt: '2026-12-14T06:29:30.000Z',
  },
];

/** A report as PLT-35 and PLT-36 send it: with the chat copy, which is gone once it is resolved. */
export function detail(patch: Partial<AiReportDetail> = {}): AiReportDetail {
  return { ...report(), chatCopy: chat(), ...patch };
}
