import type { AuditEntry } from '@/features/audit/types';

export const entry = (changes: Partial<AuditEntry> = {}): AuditEntry => ({
  id: 'a1',
  createdAt: '2026-12-10T04:45:30.000Z',
  societyId: 's1',
  institutionId: null,
  actor: { userId: 'u1', roleCode: 1, displayName: 'Ananya Rao', viaSupportAccess: false },
  action: 'owner.add',
  entityType: 'owner',
  entityId: 'e1',
  outcome: 1,
  reason: null,
  requestId: 'req-9',
  oldValues: null,
  newValues: { email: 'o***@school.example', displayName: 'Meera Iyer' },
  ...changes,
});
