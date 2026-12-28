'use client';

import { ChooseRole } from '@/features/school/choose-role';
import { RequireSchoolUser } from '@/features/school/school-guard';

export default function ChooseRolePage() {
  return <RequireSchoolUser withRole={false}>{(me) => <ChooseRole me={me} />}</RequireSchoolUser>;
}
