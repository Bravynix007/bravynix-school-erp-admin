import type { Metadata } from 'next';
import { NoteScreen } from '@/features/school/notes/note-screen';

export const metadata: Metadata = { title: 'Note' };

export default function Page() {
  return <NoteScreen />;
}
