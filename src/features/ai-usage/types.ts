import type { PageMeta } from '@/lib/api/envelope';

/** What one question costs, an estimate (PLT-46, API design 10.28a). */
export interface QuestionCost {
  /** Rupees with four decimals. */
  costPerQuestionInr: string;
  /** The average of real use; otherwise the price of a typical question. */
  costFromOwnUse: boolean;
}

/** One Institution's AI use of a month, with its cap (PLT-46, API design 10.28a). */
export interface AiUsageRow extends QuestionCost {
  institutionId: string;
  institutionName: string;
  societyId: string;
  societyName: string;
  aiEnabled: boolean;
  /** `null`: the platform default. */
  monthlyQuestionCap: number | null;
  effectiveCap: number;
  questionsToday: number;
  questionsThisMonth: number;
  inputTokensThisMonth: number;
  outputTokensThisMonth: number;
  /** Rupees with four decimals; an estimate, not a bill. */
  estimatedCostInr: string;
  capUsedPercent: number;
  version: number;
}

/** What the page says about the whole platform beside its rows. */
export interface AiPlatformInfo extends QuestionCost {
  defaultMonthlyQuestionCap: number;
  /** The `AI_PAUSED` setting: every Institution is refused at once. */
  paused: boolean;
}

export interface AiUsagePage {
  items: AiUsageRow[];
  meta: PageMeta;
  platform: AiPlatformInfo;
}

/** `questionsThisMonth` is the API's default; the other puts the Institutions nearest their cap first. */
export type AiUsageSort = 'questionsThisMonth' | 'capUsedPercent';

export interface AiUsageQuery {
  /** `YYYY-MM`; empty for this month in India. */
  month: string;
  /** Sent only from 2 characters, like every search (API design 10.28a). */
  q: string;
  sort: AiUsageSort;
  page: number;
  limit: number;
}

/** PLT-47 body: the `version` read with the row, and the settings to change. */
export interface AiSettingsBody {
  version: number;
  aiEnabled?: boolean;
  /** 0 to 1,000,000, or `null` for the platform default. */
  monthlyQuestionCap?: number | null;
}
