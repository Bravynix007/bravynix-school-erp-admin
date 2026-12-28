'use client';

import { IconX } from '@tabler/icons-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ModalDialog } from '@/components/ui/modal-dialog';
import type { NavGroup } from '@/config/navigation';
import { cn } from '@/lib/cn';
import { useWords } from '@/words/words';

/** `/societies/` and `/societies/workspace/` both light up Societies. */
function isActive(pathname: string, href: string): boolean {
  const path = pathname.replace(/\/$/, '');
  return path === href || path.startsWith(`${href}/`);
}

function NavList({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <div className="flex flex-1 flex-col gap-5">
      {groups.map((group) => (
        <div key={group.title ?? group.items[0]?.href}>
          {group.title ? (
            <p className="mb-1 px-3 text-overline font-semibold tracking-[0.06em] text-on-frame-muted uppercase">
              {group.title}
            </p>
          ) : null}
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const active = isActive(pathname, item.href);
              const ItemIcon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'relative flex min-h-10 items-center gap-3 rounded-md px-3 py-1 text-body transition-colors',
                      active
                        ? 'bg-frame-active text-white before:absolute before:top-2 before:bottom-2 before:left-0 before:w-[3px] before:rounded-full before:bg-primary-tint'
                        : 'hover:bg-frame-active/60 hover:text-white',
                    )}
                  >
                    <ItemIcon size={20} stroke={1.5} aria-hidden="true" className="shrink-0" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

interface NavProps {
  /** The name at the top: the product the pages belong to. */
  brand: ReactNode;
  /** The name of the navigation, for assistive technology. */
  label: string;
  groups: NavGroup[];
}

/** Ink sidebar, 248 px (DESIGN.md 8, 9). */
export function Sidebar({ brand, label, groups }: NavProps) {
  return (
    <nav
      aria-label={label}
      className="on-frame hidden w-62 shrink-0 flex-col bg-frame px-3 py-5 text-on-frame lg:flex"
    >
      <div className="mb-6 px-3 text-h3 font-semibold text-white">{brand}</div>
      <NavList groups={groups} />
    </nav>
  );
}

/** The same navigation on a narrow screen, where the sidebar is not drawn: it slides over the page. */
export function NavDrawer({
  open,
  onClose,
  brand,
  label,
  groups,
}: NavProps & { open: boolean; onClose: () => void }) {
  const t = useWords();
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      dismissOnBackdrop
      aria-label={label}
      className="on-frame fixed top-0 bottom-0 left-0 h-dvh w-72 max-w-[85vw] bg-frame text-on-frame"
    >
      <nav aria-label={label} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-5">
        <div className="mb-6 flex items-start gap-3 pl-3">
          <div className="min-w-0 flex-1 text-h3 font-semibold text-white">{brand}</div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('dismiss')}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-md hover:bg-frame-active hover:text-white"
          >
            <IconX size={20} aria-hidden="true" />
          </button>
        </div>
        <NavList groups={groups} onNavigate={onClose} />
      </nav>
    </ModalDialog>
  );
}
