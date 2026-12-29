import type { Metadata } from 'next';
import { NoteAddScreen } from '@/features/school/notes/note-add-screen';

export const metadata: Metadata = { title: 'New note' };

export default function Page() {
  return <NoteAddScreen />;
}
