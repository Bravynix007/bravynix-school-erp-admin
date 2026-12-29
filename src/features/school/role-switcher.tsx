'use client';

import { IconChevronDown } from '@tabler/icons-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import type { Me } from '@/lib/auth/auth-api';
import { SCHOOL_HOME } from '@/lib/auth/me';
import { useWords } from '@/words/words';
import { RoleChoices } from './role-choices';
import { roleTitle } from './roles';

/** A button that opens the person's other roles; choosing one goes to that role's home. */
export function RoleSwitcher({
  me,
  children,
  label,
}: {
  me: Me;
  /** What the button shows. */
  children: ReactNode;
  /** The button's full name, which includes what it shows. */
  label?: string;
}) {
  const t = useWords();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        aria-haspopup="dialog"
        aria-label={label}
        onClick={() => setOpen(true)}
      >
        {children}
        <IconChevronDown size={16} aria-hidden="true" />
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t('switchRole')}
        description={t('switchRoleDetail')}
        footer={
          <Button variant="secondary" onClick={() => setOpen(false)}>
            {t('back')}
          </Button>
        }
      >
        <RoleChoices
          me={me}
          onChosen={() => {
            setOpen(false);
            router.replace(SCHOOL_HOME);
          }}
        />
      </Dialog>
    </>
  );
}

/** The role in use, as the top bar names it. */
export function ActiveRole({ me }: { me: Me }) {
  const t = useWords();
  const active = me.session.activeContext;
  if (!active) return null;
  const title = roleTitle(t, active.roleCode);
  return me.contexts.length > 1 ? (
    <RoleSwitcher me={me} label={`${title}, ${t('switchRole')}`}>
      {title}
    </RoleSwitcher>
  ) : (
    <span className="text-label text-ink-secondary">{title}</span>
  );
}
