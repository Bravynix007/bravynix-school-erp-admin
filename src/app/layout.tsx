import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: { default: 'BravyNix Console', template: '%s · BravyNix Console' },
  description: 'BravyNix School ERP Super Admin console',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#16222C',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
