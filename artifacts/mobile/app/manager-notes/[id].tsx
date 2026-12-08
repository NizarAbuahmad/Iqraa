import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useManagerText } from '@/components/school/ManagerPage';
import { ReviewThread } from '@/components/school/ReviewThread';
import { TeacherNotesPage } from '@/components/school/TeacherNotesPage';

export default function ManagerNoteScreen() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const { ar } = useManagerText();
  const reviewId = String((Array.isArray(id) ? id[0] : id) ?? '');
  return (
    <TeacherNotesPage title={ar ? 'ملاحظات المدير' : 'Manager notes'}>
      <ReviewThread reviewId={reviewId} />
    </TeacherNotesPage>
  );
}
