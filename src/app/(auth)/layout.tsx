import type { ReactNode } from 'react';
import { SignInPage } from '@/features/auth/sign-in-page';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <SignInPage>{children}</SignInPage>;
}
