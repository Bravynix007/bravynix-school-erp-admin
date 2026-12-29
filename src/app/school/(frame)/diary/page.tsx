import type { Metadata } from 'next';
import { DiaryScreen } from '@/features/school/diary/diary-screen';

export const metadata: Metadata = { title: 'Diary' };

export default function Page() {
  return <DiaryScreen />;
}
