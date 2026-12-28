'use client';

import { ChooseRole } from './choose-role';
import { RequireSchoolUser } from './school-guard';

export function ChooseRolePage() {
  return <RequireSchoolUser withRole={false}>{(me) => <ChooseRole me={me} />}</RequireSchoolUser>;
}
