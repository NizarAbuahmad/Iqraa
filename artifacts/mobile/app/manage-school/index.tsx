/**
 * «إدارة المدرسة» — the manager's overview (spec 2026-12-04-school-manager-design.md §3.1):
 * join requests with approve/reject (hidden when none), and a row per teacher with this
 * week's one-line summary, sorted by name. Above them, the review inbox row «بانتظار المراجعة» with its count.
 */
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useQueryClient } from '@tanstack/react-query';
import { MY_SCHOOL_QUERY_KEY, approveRequest, getMySchool, getSchoolActivity, listRequests, listSchoolReviews, rejectRequest, type JoinRequest, type SchoolActivity } from '@/services/school';
import { activityLine, isIdle } from '@/services/schoolFollowUp';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { PressableScale } from '@/components/ui/PressableScale';
import { Chip, ListCard, ManagerPage, useManagerReveal, useManagerText } from '@/components/school/ManagerPage';
import { TourTarget } from '@/components/tour/TourTarget';
import { useLanguage } from '@/context/LanguageContext';
import { useManagerTour } from '@/hooks/useManagerTour';
import { ICON } from '@/constants/icons';
import { SPACE } from '@/constants/theme';

export default function ManageSchoolScreen() {
  return <ManagerPage>{school => <Overview schoolId={school.id} />}</ManagerPage>;
}

function Overview({ schoolId }: { schoolId: string }) {
  const colors = useColors();
  const { ar, lang, isRTL, row, body, caption, heading } = useManagerText();
  const { t: tr } = useLanguage();
  // The tour rings the four targets below; `ManagerPage` renders this only for a manager.
  const reveal = useManagerReveal();
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [activity, setActivity] = useState<SchoolActivity | null>(null);
  const [pendingReviews, setPendingReviews] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const inFlight = useRef(false);
  const { replay } = useManagerTour(true, activity !== null || !!loadError);

  const load = useCallback(async () => {
    setLoadError('');
    const [r, a, w, p] = await Promise.all([listRequests(schoolId), getSchoolActivity(schoolId, 'week'), getMySchool().then(x => x.waiting?.pendingReviews ?? null, () => null), listSchoolReviews(schoolId, 'pending').then(x => x.items.length, () => null)]);
    setRequests(r.items);
    setActivity(a);
    // /school/me counts only what this manager can still act on (and is not capped at 200); the list length is the fallback.
    setPendingReviews(w ?? p);
  }, [schoolId]);
  const refresh = useCallback(() => load().catch(e => setLoadError(schoolErrorMessage(e, lang))), [load, lang]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const queryClient = useQueryClient();
  const act = async (fn: () => Promise<unknown>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try { await fn(); void queryClient.invalidateQueries({ queryKey: MY_SCHOOL_QUERY_KEY }); } catch (e) { setError(schoolErrorMessage(e, lang)); }
    finally { await refresh(); inFlight.current = false; setBusy(false); }
  };
  const nameOf = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`.trim();
  const chevron = <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.md} color={colors.mutedForeground} />;

  return (
    <>
      {!!error && <Text style={[body, { color: colors.destructive }]}>{error}</Text>}
      {!!loadError && (
        <View style={{ gap: SPACE.sm, alignItems: 'flex-start' }}>
          <Text style={[body, { color: colors.destructive }]}>{loadError}</Text>
          <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={() => void refresh()} />
        </View>
      )}
      <View style={{ gap: SPACE.sm }}>
        <TourTarget id="manage-reviews" reveal={reveal}>
          <ListCard rows={[
            <PressableScale key="reviews" accessibilityLabel={`${ar ? 'بانتظار المراجعة' : 'Waiting for review'}${pendingReviews === null ? '' : `: ${pendingReviews}`}`}
              onPress={() => router.push('/manage-school/reviews' as never)}
              style={{ flexDirection: row, alignItems: 'center', gap: SPACE.sm, minHeight: 44 }}>
              <Text style={[body, { flex: 1 }]}>{ar ? 'بانتظار المراجعة' : 'Waiting for review'}</Text>
              {pendingReviews !== null && <Text style={body}>{pendingReviews}</Text>}
              {chevron}
            </PressableScale>,
          ]} />
        </TourTarget>
        <View style={{ flexDirection: row, flexWrap: 'wrap', gap: SPACE.sm }}>
          <Chip label={tr('tourManagerReplay')} color={colors.primary} onPress={replay} />
          <Chip label={ar ? 'دليل مدير المدرسة' : 'School manager’s guide'} color={colors.primary}
            onPress={() => router.push('/manager-guide' as never)} />
        </View>
      </View>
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
          <TourTarget id="manage-follow-up" reveal={reveal}>
            <Chip label={ar ? 'المتابعة' : 'Follow-up'} color={colors.primary} onPress={() => router.push('/manage-school/activity' as never)} />
          </TourTarget>
        </View>
        {!activity && !loadError && <ActivityIndicator color={colors.primary} />}
        {activity && activity.teachers.length === 0 && <Text style={caption}>{ar ? 'لا يوجد معلمون بعد.' : 'No teachers yet.'}</Text>}
        {activity && activity.teachers.length > 0 && (
          <TourTarget id="manage-teachers" reveal={reveal}>
            <ListCard rows={activity.teachers.map(t => (
              <PressableScale key={t.id} accessibilityLabel={`${nameOf(t)}. ${activityLine(t.counts, lang)}`}
                onPress={() => router.push({ pathname: '/manage-school/teacher/[id]', params: { id: t.id } } as never)}
                style={{ flexDirection: row, alignItems: 'center', gap: SPACE.sm, minHeight: 44 }}>
                <View style={{ flex: 1, gap: SPACE.xxs }}>
                  <Text style={body}>{nameOf(t)}{t.isManager ? (ar ? ' · مدير' : ' · Manager') : ''}</Text>
                  <Text style={isIdle(t.counts) ? caption : [caption, { color: colors.foreground }]}>{activityLine(t.counts, lang)}</Text>
                </View>
                {chevron}
              </PressableScale>
            ))} />
          </TourTarget>
        )}
      </View>
      <TourTarget id="manage-settings" reveal={reveal}>
        <Chip label={ar ? 'الرمز والمديرون والمعلمون' : 'Code, managers and teachers'} color={colors.primary}
          onPress={() => router.push('/school-settings' as never)} />
      </TourTarget>
    </>
  );
}
