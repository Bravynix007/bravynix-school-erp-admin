/** PLT-01: the platform in numbers (API design 10.4f). */
export interface PlatformDashboard {
  /** Active Societies. */
  societies: number;
  /** Active Institutions inside active Societies. */
  institutions: number;
  /** The students of the active Institutions of active Societies. */
  activeStudents: number;
  duesOutstandingAmount: string;
  duesCollectedThisMonthAmount: string;
  duesCollectedLastMonthAmount: string;
  /** `null` until AI reports exist. */
  openAiReports: number | null;
}
