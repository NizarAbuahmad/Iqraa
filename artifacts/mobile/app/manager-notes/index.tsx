/**
 * «ملاحظات المدير»: what the teacher sent to their school manager, newest first, with its
 * status and the number of notes. Tap opens the thread (spec 2026-12-04, §4).
 */
import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/context/AuthContext';
import { useMySchool } from '@/hooks/useMySchool';
import { useMyReviews } from '@/hooks/useMyReviews';
import { reviewKindLabel, reviewStatusLabel } from '@/services/schoolReviewView';
import { dateLocale } from '@/services/dateLabels';
import { arCountPhrase } from '@/services/arCount';
import { PressableScale } from '@/components/ui/PressableScale';
import { Chip, ListCard, useManagerText } from '@/components/school/ManagerPage';
import { TeacherNotesPage } from '@/components/school/TeacherNotesPage';
import { MyAppraisals } from '@/components/school/MyAppraisals';
import { ICON } from '@/constants/icons';
import { SPACE } from '@/constants/theme';

export default function ManagerNotesScreen() {
  const colors = useColors();
  const { ar, lang, isRTL, row, body, caption } = useManagerText();
  const { user } = useAuth();
  const { data: mySchool, loading: schoolLoading, error: schoolError, reload: reloadSchool } = useMySchool(user?.role === 'teacher');
  const inSchool = user?.role === 'teacher' && !!mySchool?.school;
  const { reviews, loading, error, reload } = useMyReviews(inSchool);
  const notInSchool = !inSchool && !schoolLoading && !schoolError;
  const day = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'long', timeZone: 'Asia/Amman' });
  const sorted = [...reviews].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <TeacherNotesPage title={ar ? 'ملاحظات المدير' : 'Manager notes'}>
      <MyAppraisals enabled={inSchool} />
      {notInSchool ? <Text style={caption}>{ar ? 'أنت لست عضوًا في مدرسة.' : "You're not in a school."}</Text> : null}
      {!notInSchool && !!schoolError && !mySchool ? (
        <View style={{ gap: SPACE.sm, alignItems: 'flex-start' }}>
          <Text style={[body, { color: colors.destructive }]}>{ar ? 'تعذّر التحميل.' : "Couldn't load."}</Text>
          <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={() => void reloadSchool()} />
        </View>
      ) : null}
      {inSchool && error ? (
        <View style={{ gap: SPACE.sm, alignItems: 'flex-start' }}>
          <Text style={[body, { color: colors.destructive }]}>{ar ? 'تعذّر تحميل الملاحظات.' : "Couldn't load your notes."}</Text>
          <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={() => void reload()} />
        </View>
      ) : null}
      {(schoolLoading && !mySchool) || (inSchool && loading && reviews.length === 0) ? <ActivityIndicator color={colors.primary} /> : null}
      {inSchool && !loading && !error && sorted.length === 0 ? <Text style={caption}>{ar ? 'لم ترسل شيئًا إلى المدير بعد.' : "You haven't sent anything to the manager yet."}</Text> : null}
      {sorted.length > 0 && (
        <ListCard rows={sorted.map(r => {
          const line = [reviewKindLabel(r.sourceKind, lang), reviewStatusLabel(r.status, lang), day(r.createdAt)].join(' · ')
            + (r.commentCount > 0 ? (ar ? ` · ${arCountPhrase(r.commentCount, 'ملاحظة', 'ملاحظتان', 'ملاحظات')}` : ` · ${r.commentCount} ${r.commentCount === 1 ? 'note' : 'notes'}`) : '');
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
