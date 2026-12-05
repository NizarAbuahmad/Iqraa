/**
 * «إدارة المدرسة» — the manager's overview (spec 2026-12-04-school-manager-design.md §3.1):
 * join requests with approve/reject (hidden when none), and a row per teacher with this
 * week's one-line summary, sorted by name. «بانتظار المراجعة» arrives with PR 3.
 */
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { approveRequest, getSchoolActivity, listRequests, rejectRequest, type JoinRequest, type SchoolActivity } from '@/services/school';
import { activityLine, isIdle } from '@/services/schoolFollowUp';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { PressableScale } from '@/components/ui/PressableScale';
import { Chip, ListCard, ManagerPage, useManagerText } from '@/components/school/ManagerPage';
import { ICON } from '@/constants/icons';
import { SPACE } from '@/constants/theme';

export default function ManageSchoolScreen() {
  return <ManagerPage>{school => <Overview schoolId={school.id} />}</ManagerPage>;
}

function Overview({ schoolId }: { schoolId: string }) {
  const colors = useColors();
  const { ar, lang, isRTL, row, body, caption, heading } = useManagerText();
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [activity, setActivity] = useState<SchoolActivity | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const [r, a] = await Promise.all([listRequests(schoolId), getSchoolActivity(schoolId, 'week')]);
    setRequests(r.items);
    setActivity(a);
  }, [schoolId]);
  useFocusEffect(useCallback(() => { void load().catch(e => setError(schoolErrorMessage(e, lang))); }, [load, lang]));

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try { await fn(); await load(); } catch (e) { setError(schoolErrorMessage(e, lang)); } finally { setBusy(false); }
  };
  const nameOf = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`.trim();
  const chevron = <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.md} color={colors.mutedForeground} />;

  return (
    <>
      {!!error && <Text style={[body, { color: colors.destructive }]}>{error}</Text>}
      {requests.length > 0 && (
        <View style={{ gap: SPACE.md }}>
          <Text style={heading}>{ar ? 'طلبات الانضمام' : 'Requests to join'}</Text>
          <ListCard rows={requests.map(r => (
            <View key={r.id} style={{ flexDirection: row, alignItems: 'center', gap: SPACE.sm, flexWrap: 'wrap' }}>
              <Text numberOfLines={1} style={[body, { flex: 1, minWidth: 140 }]}>{nameOf(r) || r.email}</Text>
              <Chip label={ar ? 'موافقة' : 'Approve'} disabled={busy} color={colors.primary} onPress={() => void act(() => approveRequest(schoolId, r.id))} />
              <Chip label={ar ? 'رفض' : 'Decline'} disabled={busy} color={colors.destructive} onPress={() => void act(() => rejectRequest(schoolId, r.id))} />
            </View>
          ))} />
        </View>
      )}
      <View style={{ gap: SPACE.md }}>
        <View style={{ flexDirection: row, alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={heading}>{ar ? 'المعلمون · هذا الأسبوع' : 'Teachers · this week'}</Text>
          <Chip label={ar ? 'المتابعة' : 'Follow-up'} color={colors.primary} onPress={() => router.push('/manage-school/activity' as never)} />
        </View>
        {activity && (
          <ListCard rows={activity.teachers.map(t => (
            <PressableScale key={t.id} accessibilityLabel={nameOf(t)}
              onPress={() => router.push({ pathname: '/manage-school/teacher/[id]', params: { id: t.id } } as never)}
              style={{ flexDirection: row, alignItems: 'center', gap: SPACE.sm, minHeight: 44 }}>
              <View style={{ flex: 1, gap: SPACE.xxs }}>
                <Text numberOfLines={1} style={body}>{nameOf(t)}{t.isManager ? (ar ? ' · مدير' : ' · Manager') : ''}</Text>
                <Text style={isIdle(t.counts) ? caption : [caption, { color: colors.foreground }]}>{activityLine(t.counts, lang)}</Text>
              </View>
              {chevron}
            </PressableScale>
          ))} />
        )}
      </View>
      <Chip label={ar ? 'الرمز والمديرون والمعلمون' : 'Code, managers and teachers'} color={colors.primary}
        onPress={() => router.push('/school-settings' as never)} />
    </>
  );
}
