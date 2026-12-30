/**
 * «تقييم المدير لي» on the teacher's «ملاحظات المدير» page (spec 2026-12-29-teacher-appraisal-design.md §5):
 * the appraisals about me that my school's manager has finalised. Drawn only when there is at least one,
 * so a teacher with none sees nothing new; a failed load offers a retry. No unread count (that needs a
 * "seen" marker and another migration).
 */
import React, { useCallback, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { listMyAppraisals, type AppraisalSummary } from '@/services/school';
import { appraisalLine } from '@/services/teacherAppraisal';
import { dateLocale } from '@/services/dateLabels';
import { Chip, ListCard, useManagerText } from '@/components/school/ManagerPage';
import { PressableScale } from '@/components/ui/PressableScale';
import { ICON } from '@/constants/icons';
import { SPACE } from '@/constants/theme';

export function MyAppraisals({ enabled }: { enabled: boolean }) {
  const colors = useColors();
  const { ar, lang, isRTL, row, body, caption, heading } = useManagerText();
  const [items, setItems] = useState<AppraisalSummary[]>([]);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);

  const load = useCallback(() => {
    if (!enabled) { setItems([]); return; }
    const mine = ++seq.current;
    setFailed(false);
    listMyAppraisals().then(
      r => { if (mine === seq.current) setItems(r.items); },
      () => { if (mine === seq.current) setFailed(true); },
    );
  }, [enabled]);
  useFocusEffect(useCallback(() => { load(); return () => { seq.current++; }; }, [load]));

  const day = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'long', timeZone: 'Asia/Amman' });
  if (!enabled || (items.length === 0 && !failed)) return null;
  return (
    <View style={{ gap: SPACE.md }}>
      <Text accessibilityRole="header" style={heading}>{ar ? 'تقييم المدير لي' : 'Appraisals of me'}</Text>
      <Text style={caption}>{ar ? 'تقييمات داخلية كتبها مدير مدرستك واعتمدها.' : 'Internal appraisals your school manager has written and finalised.'}</Text>
      {failed ? (
        <View style={{ gap: SPACE.sm, alignItems: 'flex-start' }}>
          <Text style={[body, { color: colors.destructive }]}>{ar ? 'تعذّر تحميل التقييمات.' : "Couldn't load your appraisals."}</Text>
          <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={load} />
        </View>
      ) : (
        <ListCard rows={items.map(a => {
          const line = appraisalLine(a, lang, day(a.finalisedAt ?? a.updatedAt), { forTeacher: true });
          return (
            <PressableScale key={a.id} accessibilityRole="button" accessibilityLabel={`${ar ? 'تقييم' : 'Appraisal'}. ${line}`}
              onPress={() => router.push(`/manager-notes/appraisal/${a.id}` as never)}
              style={{ flexDirection: row, alignItems: 'center', gap: SPACE.sm, minHeight: 44 }}>
              <View style={{ flex: 1, gap: SPACE.xxs }}>
                <Text style={body}>{line}</Text>
              </View>
              <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.md} color={colors.mutedForeground} />
            </PressableScale>
          );
        })} />
      )}
    </View>
  );
}
