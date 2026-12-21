import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ManagerPage, useManagerText } from '@/components/school/ManagerPage';
import { ReviewThread } from '@/components/school/ReviewThread';

export default function ManagerReviewScreen() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const { ar } = useManagerText();
  const reviewId = String((Array.isArray(id) ? id[0] : id) ?? '');
  return <ManagerPage title={ar ? 'مراجعة' : 'Review'}>{() => <ReviewThread reviewId={reviewId} />}</ManagerPage>;
}
