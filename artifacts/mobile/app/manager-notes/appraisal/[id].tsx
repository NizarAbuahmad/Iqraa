/**
 * One finalised appraisal about me, read-only (spec 2026-12-29-teacher-appraisal-design.md §5). The server
 * answers 404 for a draft, for someone else's, and once I have left the school; all three read «لم يُعثر على المطلوب».
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { getAppraisal, type AppraisalDetail } from '@/services/school';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { Chip, useManagerText } from '@/components/school/ManagerPage';
import { AppraisalReadOnly } from '@/components/school/AppraisalReadOnly';
import { TeacherNotesPage } from '@/components/school/TeacherNotesPage';
import { SPACE } from '@/constants/theme';

export default function MyAppraisalScreen() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const appraisalId = String((Array.isArray(id) ? id[0] : id) ?? '');
  const colors = useColors();
  const { ar, lang, body, caption } = useManagerText();
  const [detail, setDetail] = useState<AppraisalDetail | null>(null);
  const [error, setError] = useState<{ kind: 'gone' | 'failed'; message: string } | null>(null);
  const seq = useRef(0);

  // another appraisal: nothing of the previous one may stay on screen
  useEffect(() => { setDetail(null); setError(null); }, [appraisalId]);

  const load = useCallback(() => {
    const mine = ++seq.current;
    setError(null);
    getAppraisal(appraisalId).then(
      r => { if (mine === seq.current) setDetail(r.appraisal); },
      e => {
        if (mine !== seq.current) return;
        // 404: a draft, someone else's, or I have left the school. Retrying cannot help, and old content must go.
        if ((e as { status?: unknown } | null)?.status === 404) { setDetail(null); setError({ kind: 'gone', message: '' }); }
        else setError({ kind: 'failed', message: schoolErrorMessage(e, lang) });
      },
    );
  }, [appraisalId, lang]);
  useFocusEffect(useCallback(() => { load(); return () => { seq.current++; }; }, [load]));

  return (
    <TeacherNotesPage title={ar ? 'تقييمي' : 'My appraisal'}>
      {error?.kind === 'gone' ? (
        <Text style={caption}>{ar ? 'هذا التقييم غير متاح.' : 'This appraisal is not available.'}</Text>
      ) : detail ? <AppraisalReadOnly appraisal={detail} lang={lang} /> : error ? (
        <View style={{ gap: SPACE.sm, alignItems: 'flex-start' }}>
          <Text style={[body, { color: colors.destructive }]}>{error.message}</Text>
          <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={load} />
        </View>
      ) : <ActivityIndicator color={colors.primary} />}
    </TeacherNotesPage>
  );
}
