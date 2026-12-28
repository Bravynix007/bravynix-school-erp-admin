'use client';

import { Switch } from '@/components/ui/switch';
import { setShortcutsEnabled, useShortcutsEnabled } from '@/lib/shortcuts';
import { EnvBadge, SignOutButton, TopBarFrame } from './top-bar-frame';

/** The console's top bar: environment badge, keyboard shortcuts and sign-out. */
export function TopBar() {
  const shortcuts = useShortcutsEnabled();
  return (
    <TopBarFrame>
      <div className="flex items-center gap-3">
        <span className="text-h3 font-semibold lg:hidden">BravyNix Console</span>
        <EnvBadge />
      </div>
      <div className="flex items-center gap-3">
        <Switch
          label="Single-key shortcuts"
          shortLabel="Shortcuts"
          checked={shortcuts}
          onChange={setShortcutsEnabled}
        />
        <SignOutButton
          label="Log out"
          failedMessage="Couldn't sign out. Check your connection and try again."
        />
      </div>
    </TopBarFrame>
  );
}
