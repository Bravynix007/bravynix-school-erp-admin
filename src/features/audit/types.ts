/** 1 Success, 2 Denied, 3 Failed (DDD 9.12). */
export type AuditOutcome = 1 | 2 | 3;

/** The entry PLT-37 and AUD-01 return (API design 9.2). The caller's address and browser are never shown. */
export interface AuditEntry {
  id: string;
  createdAt: string;
  /** Null for what the platform did on its own: a login, a platform action. */
  societyId: string | null;
  institutionId: string | null;
  actor: {
    userId: string | null;
    /** 1 Super Admin, 2 Owner, 3 Admin, 4 Teacher or Staff, 5 Parent. */
    roleCode: number | null;
    /** The name the person had when they acted, so a rename never rewrites history. */
    displayName: string | null;
    /** Done inside a read-only support session. */
    viaSupportAccess: boolean;
  };
  /** `area.verb`, such as `owner.add`. */
  action: string;
  entityType: string | null;
  entityId: string | null;
  outcome: AuditOutcome;
  reason: string | null;
  requestId: string | null;
  oldValues: unknown;
  newValues: unknown;
}

/** What PLT-37 can be narrowed by. A field left empty narrows nothing. */
export interface AuditQuery {
  societyId?: string;
  institutionId?: string;
  actorId?: string;
  actorRoleCode?: number;
  action?: string;
  /** The first and last day, `YYYY-MM-DD`, in India time. */
  from?: string;
  to?: string;
  limit: number;
}

export interface AuditPage {
  items: AuditEntry[];
  /** Null on the last page. */
  nextCursor: string | null;
}
