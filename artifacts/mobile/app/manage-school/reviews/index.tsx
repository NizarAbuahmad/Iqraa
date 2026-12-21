/**
 * The manager's review inbox: what teachers sent, in three tabs (spec 2026-12-04, §3.5).
 */
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { listSchoolReviews, type ReviewStatus, type ReviewSummary } from '@/services/school';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { reviewKindLabel, reviewStatusLabel } from '@/services/schoolReviewView';
import { dateLocale } from '@/services/dateLabels';
import { arCountPhrase } from '@/services/arCount';
import { PressableScale } from '@/components/ui/PressableScale';
import { SegmentedControl } from '@/components/generator/SegmentedControl';
import { Chip, ListCard, ManagerPage, useManagerText } from '@/components/school/ManagerPage';
import { ICON } from '@/constants/icons';
import { SPACE } from '@/constants/theme';

const TABS: ReviewStatus[] = ['pending', 'commented', 'approved'];

export default function ManagerReviewsScreen() {
  return <ManagerPage>{school => <Inbox schoolId={school.id} />}</ManagerPage>;
}

function Inbox({ schoolId }: { schoolId: string }) {
  const colors = useColors();
  const { ar, lang, isRTL, row, body, caption, heading } = useManagerText();
  const [tabIdx, setTabIdx] = useState(0);
  const [items, setItems] = useState<{ tab: ReviewStatus; list: ReviewSummary[] } | null>(null);
  const [error, setError] = useState('');
  const tab = TABS[tabIdx]!;
  const seq = useRef(0);

  const load = useCallback(() => {
    const mine = ++seq.current;
    setError('');
    listSchoolReviews(schoolId, tab).then(
      r => { if (mine === seq.current) setItems({ tab, list: r.items }); },
      e => { if (mine === seq.current) setError(schoolErrorMessage(e, lang)); },
    );
  }, [schoolId, tab, lang]);
  useFocusEffect(useCallback(() => { load(); return () => { seq.current++; }; }, [load]));

  const day = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'long', timeZone: 'Asia/Amman' });
  const empty: Record<ReviewStatus, string> = {
    pending: ar ? 'لا شيء بانتظار المراجعة.' : 'Nothing is waiting for review.',
    commented: ar ? 'لا مواد عليها ملاحظات.' : 'Nothing has notes.',
    approved: ar ? 'لا مواد معتمدة بعد.' : 'Nothing approved yet.',
  };
  const fresh = items?.tab === tab ? items.list : null;

  return (
    <>
      <Text accessibilityRole="header" style={heading}>{ar ? 'المراجعات' : 'Reviews'}</Text>
      <SegmentedControl label={ar ? 'الحالة' : 'Status'} options={TABS.map(s => reviewStatusLabel(s, lang))}
        index={tabIdx} onChange={setTabIdx} accent={colors.primary} />
      {!!error && (
        <View style={{ gap: SPACE.sm, alignItems: 'flex-start' }}>
          <Text style={[body, { color: colors.destructive }]}>{error}</Text>
          <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={load} />
        </View>
      )}
      {!fresh && !error && <ActivityIndicator color={colors.primary} />}
      {fresh && fresh.length === 0 && !error && <Text style={caption}>{empty[tab]}</Text>}
      {fresh && fresh.length > 0 && (
        <ListCard rows={fresh.map(r => {
          const line = [reviewKindLabel(r.sourceKind, lang), r.teacherName, day(r.createdAt)].filter(Boolean).join(' · ')
            + (r.formerTeacher ? (ar ? ' · معلم سابق' : ' · Former teacher') : '')
            + (r.commentCount > 0 ? (ar ? ` · ${arCountPhrase(r.commentCount, 'ملاحظة', 'ملاحظتان', 'ملاحظات')}` : ` · ${r.commentCount} ${r.commentCount === 1 ? 'note' : 'notes'}`) : '');
          return (
            <PressableScale key={r.id} accessibilityLabel={`${r.title}. ${line}`}
              onPress={() => router.push(`/manage-school/reviews/${r.id}` as never)}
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
    </>
  );
}
