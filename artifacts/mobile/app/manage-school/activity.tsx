/**
 * «المتابعة» — what each teacher put in front of students this week, month or semester
 * (spec 2026-12-04-school-manager-design.md §3.2). Sorted by name, as the server sends it.
 * No ranks, no red or green; an idle teacher reads one grey line.
 */
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { getSchoolActivity, type SchoolActivity } from '@/services/school';
import { SCHOOL_PERIODS, periodLabel } from '@/services/schoolFollowUp';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { gradeLabel, subjectLabel } from '@/services/classSubjects';
import { SegmentedControl } from '@/components/generator/SegmentedControl';
import { Surface } from '@/components/ui/Surface';
import { Chip, CountsBlock, ManagerPage, useManagerText } from '@/components/school/ManagerPage';
import { SPACE } from '@/constants/theme';

export default function SchoolActivityScreen() {
  const { ar } = useManagerText();
  return <ManagerPage title={ar ? 'المتابعة' : 'Follow-up'}>{school => <Activity schoolId={school.id} />}</ManagerPage>;
}

function Activity({ schoolId }: { schoolId: string }) {
  const colors = useColors();
  const { ar, lang, row, body, caption } = useManagerText();
  const [periodIdx, setPeriodIdx] = useState(0);
  const [data, setData] = useState<SchoolActivity | null>(null);
  const [error, setError] = useState('');
  const period = SCHOOL_PERIODS[periodIdx]!;
  // Only the newest request may write: a slow "week" must not overwrite a later "month".
  const seq = useRef(0);

  const load = useCallback(() => {
    const mine = ++seq.current;
    setError('');
    getSchoolActivity(schoolId, period).then(
      d => { if (mine === seq.current) setData(d); },
      e => { if (mine === seq.current) setError(schoolErrorMessage(e, lang)); },
    );
  }, [schoolId, period, lang]);
  useFocusEffect(useCallback(() => { load(); return () => { seq.current++; }; }, [load]));

  // What is on screen belongs to another period until the new answer lands.
  const shown = data && data.period === period ? data : null;
  const nameOf = (t: { firstName: string; lastName: string }) => `${t.firstName} ${t.lastName}`.trim();

  return (
    <>
      <SegmentedControl label={ar ? 'الفترة' : 'Period'} options={SCHOOL_PERIODS.map(p => periodLabel(p, lang))}
        index={periodIdx} onChange={setPeriodIdx} accent={colors.primary} />
      {!!error && (
        <View style={{ gap: SPACE.sm, alignItems: 'flex-start' }}>
          <Text style={[body, { color: colors.destructive }]}>{error}</Text>
          <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={load} />
        </View>
      )}
      {!shown && !error && <ActivityIndicator color={colors.primary} />}
      {shown && shown.teachers.length === 0 && <Text style={caption}>{ar ? 'لا يوجد معلمون بعد.' : 'No teachers yet.'}</Text>}
      {shown?.teachers.map(t => {
        const scope = [...t.subjectIds.map(s => subjectLabel(s, lang)), ...t.gradeIds.map(g => gradeLabel(g, lang))].filter(Boolean).join(' · ');
        return (
          <Surface key={t.id} style={{ padding: SPACE.lg, gap: SPACE.sm }}>
            <View style={{ flexDirection: row, alignItems: 'center', gap: SPACE.sm, flexWrap: 'wrap' }}>
              <Text style={[body, { fontFamily: 'ReadexPro_600SemiBold' }]}>{nameOf(t)}</Text>
              {t.isManager && <Text style={caption}>{ar ? 'مدير' : 'Manager'}</Text>}
            </View>
            {!!scope && <Text style={caption}>{scope}</Text>}
            <CountsBlock counts={t.counts} />
          </Surface>
        );
      })}
    </>
  );
}
