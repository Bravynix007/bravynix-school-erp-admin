import type { Metadata } from 'next';
import { NoteEditScreen } from '@/features/school/notes/note-edit-screen';

export const metadata: Metadata = { title: 'Edit note' };

export default function Page() {
  return <NoteEditScreen />;
}
