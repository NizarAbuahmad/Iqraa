/**
 * «التقييم» on a teacher's page in the manager's follow-up (spec 2026-12-29-teacher-appraisal-design.md §5):
 * this teacher's appraisals, newest first, and the button that starts a new draft. A row opens its form
 * (editable while a draft, read-only once final).
 */
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { createAppraisal, listTeacherAppraisals, type AppraisalSummary } from '@/services/school';
import { appraisalLine } from '@/services/teacherAppraisal';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { dateLocale } from '@/services/dateLabels';
import { Chip, ListCard, useManagerText } from '@/components/school/ManagerPage';
import { PressableScale } from '@/components/ui/PressableScale';
import { ICON } from '@/constants/icons';
import { SPACE } from '@/constants/theme';

export function AppraisalSection({ schoolId, teacherId }: { schoolId: string; teacherId: string }) {
  const colors = useColors();
  const { ar, lang, isRTL, row, body, caption, heading } = useManagerText();
  const [items, setItems] = useState<AppraisalSummary[] | null>(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const seq = useRef(0);
  const busy = useRef(false);

  const load = useCallback(() => {
    const mine = ++seq.current;
    setError('');
    listTeacherAppraisals(schoolId, teacherId).then(
      r => { if (mine === seq.current) setItems(r.items); },
      e => { if (mine === seq.current) setError(schoolErrorMessage(e, lang)); },
    );
  }, [schoolId, teacherId, lang]);
  useFocusEffect(useCallback(() => { load(); return () => { seq.current++; }; }, [load]));

  const start = async () => {
    if (busy.current) return;
    busy.current = true;
    setCreating(true);
    setError('');
    try {
      const r = await createAppraisal(schoolId, teacherId);
      router.push(`/manage-school/appraisal/${r.appraisal.id}` as never);
    } catch (e) {
      setError(schoolErrorMessage(e, lang));
    } finally {
      busy.current = false;
      setCreating(false);
    }
  };

  const day = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'long', timeZone: 'Asia/Amman' });
  return (
    <View style={{ gap: SPACE.md }}>
      <Text style={heading}>{ar ? 'التقييم' : 'Appraisal'}</Text>
      <Text style={caption}>{ar ? 'تقييم داخلي للمدرسة. يراه المعلم بعد الاعتماد فقط.' : 'An internal school appraisal. The teacher sees it only once it is finalised.'}</Text>
      {!!error && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{error}</Text>}
      {!!error && !items ? (
        <View style={{ alignItems: 'flex-start' }}>
          <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={load} />
        </View>
      ) : null}
      <View style={{ alignItems: 'flex-start' }}>
        <Chip label={ar ? 'تقييم جديد' : 'New appraisal'} color={colors.primary} onPress={() => void start()} disabled={creating} />
      </View>
      {!items && !error && <ActivityIndicator color={colors.primary} />}
      {items && items.length === 0 && <Text style={caption}>{ar ? 'لا تقييمات بعد.' : 'No appraisals yet.'}</Text>}
      {items && items.length > 0 && (
        <ListCard rows={items.map(a => {
          const line = appraisalLine(a, lang, day(a.finalisedAt ?? a.updatedAt));
          return (
            <PressableScale key={a.id} accessibilityRole="button" accessibilityLabel={`${ar ? 'تقييم' : 'Appraisal'}. ${line}`}
              onPress={() => router.push(`/manage-school/appraisal/${a.id}` as never)}
              style={{ flexDirection: row, gap: SPACE.sm, alignItems: 'center', minHeight: 44 }}>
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
