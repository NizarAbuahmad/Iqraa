/**
 * «ملاحظات المدير»: what the teacher sent to their school manager, newest first, with its
 * status and the number of notes. Tap opens the thread (spec 2026-12-04, §4).
 */
import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useMyReviews } from '@/hooks/useMyReviews';
import { reviewKindLabel, reviewStatusLabel } from '@/services/schoolReviewView';
import { dateLocale } from '@/services/dateLabels';
import { PressableScale } from '@/components/ui/PressableScale';
import { ListCard, useManagerText } from '@/components/school/ManagerPage';
import { TeacherNotesPage } from '@/components/school/TeacherNotesPage';
import { ICON } from '@/constants/icons';
import { SPACE } from '@/constants/theme';

export default function ManagerNotesScreen() {
  const colors = useColors();
  const { ar, lang, isRTL, row, body, caption } = useManagerText();
  const { reviews, loading } = useMyReviews(true);
  const day = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'long', timeZone: 'Asia/Amman' });
  const sorted = [...reviews].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <TeacherNotesPage title={ar ? 'ملاحظات المدير' : 'Manager notes'}>
      {loading && reviews.length === 0 ? <ActivityIndicator color={colors.primary} /> : null}
      {!loading && sorted.length === 0 ? <Text style={caption}>{ar ? 'لم ترسل شيئًا إلى المدير بعد.' : "You haven't sent anything to the manager yet."}</Text> : null}
      {sorted.length > 0 && (
        <ListCard rows={sorted.map(r => {
          const line = [reviewKindLabel(r.sourceKind, lang), reviewStatusLabel(r.status, lang), day(r.createdAt)].join(' · ')
            + (r.commentCount > 0 ? (ar ? ` · ${r.commentCount} ملاحظات` : ` · ${r.commentCount} notes`) : '');
          return (
            <PressableScale key={r.id} accessibilityLabel={`${r.title}. ${line}`}
              onPress={() => router.push(`/manager-notes/${r.id}` as never)}
              style={{ flexDirection: row, alignItems: 'center', gap: SPACE.sm, minHeight: 44 }}>
              <View style={{ flex: 1, gap: SPACE.xxs }}>
                <Text style={body}>{r.title}</Text>
                <Text style={caption}>{line}</Text>
              </View>
              <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.md} color={colors.mutedForeground} />
            </PressableScale>
          );
        })} />
      )}
    </TeacherNotesPage>
  );
}
