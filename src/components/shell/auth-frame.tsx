'use client';

import type { ReactNode } from 'react';
import { useWords } from '@/words/words';
import { Brand } from './brand';

/**
 * The sign-in pages: the ink panel that says what this is, and a card beside it. On a narrow screen only the name
 * stays above the card.
 */
export function AuthFrame({ children }: { children: ReactNode }) {
  const t = useWords();
  return (
    <main id="content" className="flex min-h-dvh flex-col bg-canvas lg:flex-row">
      <div className="on-frame flex flex-col gap-10 bg-frame px-6 py-4 text-on-frame lg:flex-1 lg:justify-between lg:p-14">
        <Brand />
        <div className="hidden max-w-md flex-col gap-4 lg:flex">
          <p className="text-[2.5rem] leading-[1.15] font-semibold text-white">{t('webHeadline')}</p>
          <p className="text-h3 leading-relaxed font-normal">{t('webIntro')}</p>
        </div>
        {/* Balances the name, so the words sit in the middle of the panel. */}
        <div className="hidden h-8 lg:block" />
      </div>
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 lg:flex-[2]">
        <div className="w-full max-w-[420px] rounded-xl border border-line bg-surface p-6 shadow-sm sm:p-8">
          {children}
        </div>
      </div>
    </main>
  );
}
