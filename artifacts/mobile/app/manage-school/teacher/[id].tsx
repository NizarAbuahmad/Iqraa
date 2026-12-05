/**
 * One teacher, as their school's manager sees them (spec 2026-12-04-school-manager-design.md
 * §3.3): counts, classes (no students), and the live list of what reached students. The
 * rows do not open yet — opening freezes a copy for a review, which is PR 3.
 */
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { getTeacherOverview, type PublishedItem, type TeacherOverview } from '@/services/school';
import { SCHOOL_PERIODS, periodLabel } from '@/services/schoolFollowUp';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { gradeLabel, subjectLabel } from '@/services/classSubjects';
import { dateLocale } from '@/services/dateLabels';
import { SegmentedControl } from '@/components/generator/SegmentedControl';
import { Chip, CountsBlock, ListCard, ManagerPage, useManagerText } from '@/components/school/ManagerPage';
import { SPACE } from '@/constants/theme';

const KIND_AR: Record<PublishedItem['kind'], string> = { exam: 'امتحان', homework: 'واجب', material: 'مادة مشاركة مع الطلاب', resource: 'مورد للصف' };
const KIND_EN: Record<PublishedItem['kind'], string> = { exam: 'Exam', homework: 'Homework', material: 'Shared material', resource: 'Class resource' };

export default function SchoolTeacherScreen() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const teacherId = (Array.isArray(id) ? id[0] : id) ?? '';
  return <ManagerPage>{school => <Teacher schoolId={school.id} teacherId={teacherId} />}</ManagerPage>;
}

function Teacher({ schoolId, teacherId }: { schoolId: string; teacherId: string }) {
  const colors = useColors();
  const { ar, lang, row, body, caption, heading } = useManagerText();
  const [periodIdx, setPeriodIdx] = useState(0);
  const [data, setData] = useState<TeacherOverview | null>(null);
  const [error, setError] = useState('');
  const period = SCHOOL_PERIODS[periodIdx]!;
  const seq = useRef(0);

  const load = useCallback(() => {
    const mine = ++seq.current;
    setError('');
    if (!teacherId) { setError(schoolErrorMessage({ status: 404, message: 'Not found' }, lang)); return; }
    getTeacherOverview(schoolId, teacherId, period).then(
      d => { if (mine === seq.current) setData(d); },
      e => { if (mine === seq.current) { setData(null); setError(schoolErrorMessage(e, lang)); } },
    );
  }, [schoolId, teacherId, period, lang]);
  useFocusEffect(useCallback(() => { load(); return () => { seq.current++; }; }, [load]));

  const day = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'long', timeZone: 'Asia/Amman' });
  const nameOf = (t: { firstName: string; lastName: string }) => `${t.firstName} ${t.lastName}`.trim();

  // The teacher may be gone (404): then there is nothing to show but the error and a retry.
  if (error && !data) {
    return (
      <View style={{ gap: SPACE.sm, alignItems: 'flex-start' }}>
        <Text style={[body, { color: colors.destructive }]}>{error}</Text>
        <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={load} />
      </View>
    );
  }
  if (!data) return <ActivityIndicator color={colors.primary} />;
  const fresh = data.period === period && data.teacher.id === teacherId;
  return (
    <>
      <Text accessibilityRole="header" style={heading}>{nameOf(data.teacher)}</Text>
      <SegmentedControl label={ar ? 'الفترة' : 'Period'} options={SCHOOL_PERIODS.map(p => periodLabel(p, lang))}
        index={periodIdx} onChange={setPeriodIdx} accent={colors.primary} />
      {!!error && (
        <View style={{ gap: SPACE.sm, alignItems: 'flex-start' }}>
          <Text style={[body, { color: colors.destructive }]}>{error}</Text>
          <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={load} />
        </View>
      )}
      {fresh ? <CountsBlock counts={data.counts} /> : !error && <ActivityIndicator color={colors.primary} />}
      <View style={{ gap: SPACE.md }}>
        <Text style={heading}>{ar ? 'الصفوف' : 'Classes'}</Text>
        {data.classes.length === 0 ? <Text style={caption}>{ar ? 'لا صفوف بعد.' : 'No classes yet.'}</Text> : (
          <ListCard rows={data.classes.map(k => {
            const name = (ar && k.nameAr.trim()) || k.name;
            const detail = [gradeLabel(k.gradeId, lang), ...k.subjectIds.map(s => subjectLabel(s, lang))].filter(Boolean).join(' · ');
            return (
              <View key={k.id} accessible accessibilityLabel={detail ? `${name}. ${detail}` : name} style={{ gap: SPACE.xxs }}>
                <Text style={body}>{name}</Text>
                {!!detail && <Text style={caption}>{detail}</Text>}
              </View>
            );
          })} />
        )}
      </View>
      <View style={{ gap: SPACE.md }}>
        <Text style={heading}>{ar ? 'ما وصل إلى الطلاب' : 'What reached students'}</Text>
        <Text style={caption}>{ar ? 'آخر ما وصل إلى الطلاب (لا يتأثر باختيار الفترة)' : 'Latest to reach students (not affected by the period)'}</Text>
        {data.published.length === 0 ? <Text style={caption}>{ar ? 'لا شيء بعد.' : 'Nothing yet.'}</Text> : (
          <ListCard rows={data.published.map(p => {
            const detail = [(ar ? KIND_AR : KIND_EN)[p.kind], p.className, p.subjectId ? subjectLabel(p.subjectId, lang) : ''].filter(Boolean).join(' · ');
            return (
              <View key={`${p.kind}:${p.id}`} accessible accessibilityLabel={`${p.title}. ${detail}. ${day(p.at)}`}
                style={{ flexDirection: row, gap: SPACE.sm, alignItems: 'center' }}>
                <View style={{ flex: 1, gap: SPACE.xxs }}>
                  <Text numberOfLines={2} style={body}>{p.title}</Text>
                  <Text style={caption}>{detail}</Text>
                </View>
                <Text style={caption}>{day(p.at)}</Text>
              </View>
            );
          })} />
        )}
      </View>
    </>
  );
}
