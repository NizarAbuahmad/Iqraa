/**
 * «إدارة المدرسة» — a manager's code, join requests, teachers and co-managers
 * (spec 2026-12-04-school-manager-design.md §3.6). The server decides who may do
 * what (routes/school.ts answers 404 to a non-manager); this screen only shows it.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useMySchool } from '@/hooks/useMySchool';
import { useAuth } from '@/context/AuthContext';
import {
  addManager, approveRequest, getSchoolCode, listRequests, listTeachers, rejectRequest,
  removeManager, removeTeacher, rotateSchoolCode, type JoinRequest, type SchoolTeacher,
} from '@/services/school';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { BackButton } from '@/components/ui/BackButton';
import { Band } from '@/components/ui/Band';
import { useLightStatusBar } from '@/hooks/useLightStatusBar';
import { SPACE, TYPE } from '@/constants/theme';

/** Text on the brand band: `hero` stays deep in both schemes, so white reads on it. */
const ON_BAND = '#FFFFFF';

const nameOf =(p: { firstName: string; lastName: string; email: string | null }) =>
  `${p.firstName} ${p.lastName}`.trim() || p.email || '';

export default function SchoolSettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { isRTL, lang } = useLanguage();
  const ar = lang === 'ar';
  const { data: me, loading: meLoading, error: meError, reload: reloadMe } = useMySchool();
  const { user } = useAuth();
  const schoolId = me?.school && me.managesSchoolIds.includes(me.school.id) ? me.school.id : null;
  // The band is drawn only once there is a school to manage; the plain states have a light top.
  useLightStatusBar(!!schoolId);

  const [code, setCode] = useState('');
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [teachers, setTeachers] = useState<SchoolTeacher[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  /** Two taps for anything that cannot be undone from this screen. */
  const [confirm, setConfirm] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!schoolId) return;
    const [c, r, t] = await Promise.all([getSchoolCode(schoolId), listRequests(schoolId), listTeachers(schoolId)]);
    setCode(c.code);
    setRequests(r.items);
    setTeachers(t.items);
  }, [schoolId]);

  useEffect(() => { void load().catch(e => setError(schoolErrorMessage(e, lang))); }, [load, lang]);

  /**
   * Runs one action then reloads. The confirmation step is cleared only on success, so a
   * failed action (a 409 on approve, say) leaves the screen as it was: the request stays
   * listed and «رفض» stays available.
   */
  const run = async (fn: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
      setConfirm(null);
      await load();
      return true;
    } catch (e) {
      setError(schoolErrorMessage(e, lang));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const align = isRTL ? 'right' : 'left';
  const row = isRTL ? 'row-reverse' : 'row';
  const body = { color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: align } as const;
  const caption = { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, textAlign: align } as const;
  const heading = { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg, textAlign: align } as const;
  const chip = (label: string, onPress: () => void, color: string) => (
    <Pressable accessibilityRole="button" disabled={busy} onPress={onPress}
      style={[styles.chip, { borderRadius: colors.radius, borderColor: color, opacity: busy ? 0.5 : 1 }]}>
      <Text style={{ color, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.label }}>{label}</Text>
    </Pressable>
  );
  /** A list as one card, its rows parted by hairlines, so neighbouring rows never run together. */
  const listCard = (rows: React.ReactNode[]) => (
    <View style={[styles.list, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>{rows}</View>
  );
  const listRow = (i: number) => [styles.listRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }];
  const twoTap = (key: string, label: string, sure: string, action: () => Promise<unknown>) =>
    confirm === key ? chip(sure, () => void run(action), colors.destructive) : chip(label, () => setConfirm(key), colors.destructive);

  if (meLoading && !me) {
    return <View style={[styles.center, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} /></View>;
  }
  if (!me && meError) {
    // Could not tell whether this account manages a school: say so, never "not a manager".
    return (
      <View style={[styles.center, { backgroundColor: colors.background, gap: SPACE.md }]}>
        <Text style={[body, { color: colors.destructive, textAlign: 'center' }]}>{schoolErrorMessage(meError, lang)}</Text>
        <Pressable accessibilityRole="button" onPress={() => void reloadMe()}
          style={[styles.chip, { borderRadius: colors.radius, borderColor: colors.primary }]}>
          <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.label }}>
            {ar ? 'إعادة المحاولة' : 'Try again'}
          </Text>
        </Pressable>
      </View>
    );
  }
  if (!schoolId) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={body}>{ar ? 'هذه الصفحة لمدير المدرسة فقط' : 'This page is for the school manager only'}</Text>
      </View>
    );
  }

  const shareCode = () => {
    // Web without the share sheet: Share.share rejects, so copy the code instead.
    const nav = Platform.OS === 'web' && typeof navigator !== 'undefined' ? navigator : null;
    if (nav && typeof nav.share !== 'function') {
      void nav.clipboard?.writeText(code).then(
        () => setNotice(ar ? 'نُسخ الرمز' : 'Code copied'),
        () => undefined,
      );
      return;
    }
    void Share.share({
      message: ar
        ? `للانضمام إلى ${me!.school!.name} في تطبيق إقرأ: افتح «مدرستي» من الملف الشخصي وأدخل الرمز ${code}`
        : `To join ${me!.school!.name} on Iqrra: open "My school" in your profile and enter the code ${code}`,
    }).catch(() => undefined);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: SPACE.hero }}>
        {/* The band spans the window; its text and the page below keep the content width. */}
        <Band color={colors.hero} motif="leaf" style={{ paddingTop: insets.top + SPACE.xl, paddingHorizontal: SPACE.xl, paddingBottom: SPACE.xl }}>
          <View style={styles.column}>
            <BackButton color={ON_BAND} style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start', marginBottom: SPACE.sm }} />
            <Text style={{ color: ON_BAND, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: align }}>
              {me!.school!.name}
            </Text>
          </View>
        </Band>

        <View style={[styles.column, { padding: SPACE.xl, gap: SPACE.xl }]}>
          {!!error && <Text style={[body, { color: colors.destructive }]}>{error}</Text>}
          {!!notice && <Text style={caption}>{notice}</Text>}

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>
            <Text style={heading}>{ar ? 'رمز المدرسة' : 'School code'}</Text>
            <Text selectable style={[styles.code, { color: colors.foreground }]}>{code}</Text>
            <Text style={caption}>
              {ar ? 'شاركه مع معلمي مدرستك. ستوافق أنت على كل طلب انضمام.' : 'Share it with your teachers. You approve every request to join.'}
            </Text>
            <View style={{ flexDirection: row, gap: SPACE.sm, flexWrap: 'wrap' }}>
              {chip(ar ? 'مشاركة الرمز' : 'Share code', shareCode, colors.primary)}
              {twoTap('rotate', ar ? 'رمز جديد' : 'New code',
                ar ? 'تأكيد: الرمز القديم سيتوقف' : 'Confirm: the old code stops working',
                () => rotateSchoolCode(schoolId))}
            </View>
          </View>

          <View style={{ gap: SPACE.md }}>
            <Text style={heading}>{ar ? 'طلبات الانضمام' : 'Requests to join'}</Text>
            {requests.length === 0 ? <Text style={caption}>{ar ? 'لا توجد طلبات.' : 'No requests.'}</Text> : listCard(requests.map((r, i) => (
              <View key={r.id} style={[listRow(i), { flexDirection: row, alignItems: 'center', gap: SPACE.sm, flexWrap: 'wrap' }]}>
                <Text numberOfLines={1} style={[body, { flex: 1, minWidth: 140 }]}>{nameOf(r)}{r.email && r.email !== nameOf(r) ? ` · ${r.email}` : ''}</Text>
                {chip(ar ? 'موافقة' : 'Approve', () => void run(() => approveRequest(schoolId, r.id)), colors.primary)}
                {chip(ar ? 'رفض' : 'Decline', () => void run(() => rejectRequest(schoolId, r.id)), colors.destructive)}
              </View>
            )))}
          </View>

          <View style={{ gap: SPACE.md }}>
            <Text style={heading}>{ar ? 'المعلمون' : 'Teachers'}</Text>
            {listCard(teachers.map((t, i) => (
              <View key={t.id} style={[listRow(i), { gap: SPACE.sm }]}>
                <View style={{ flexDirection: row, alignItems: 'center', gap: SPACE.sm }}>
                  <Text numberOfLines={1} style={[body, { flex: 1 }]}>{nameOf(t)}</Text>
                  {t.isManager && <Text style={caption}>{ar ? 'مدير' : 'Manager'}</Text>}
                </View>
                {t.id !== user?.id && (
                  <View style={{ flexDirection: row, gap: SPACE.sm, flexWrap: 'wrap' }}>
                    {t.isManager
                      ? twoTap(`demote:${t.id}`, ar ? 'إلغاء الإدارة' : 'Remove as manager',
                          ar ? 'تأكيد إلغاء الإدارة' : 'Confirm', () => removeManager(schoolId, t.id))
                      : chip(ar ? 'تعيين مديرًا' : 'Make manager', () => void run(() => addManager(schoolId, t.id)), colors.primary)}
                    {twoTap(`remove:${t.id}`, ar ? 'إزالة من المدرسة' : 'Remove from school',
                      ar ? 'تأكيد: لن يرى المدير بعدها أعماله' : 'Confirm: you will no longer see their work',
                      () => removeTeacher(schoolId, t.id))}
                  </View>
                )}
              </View>
            )))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACE.page },
  card: { padding: SPACE.lg, borderWidth: 1, gap: SPACE.md },
  column: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  list: { borderWidth: 1 },
  listRow: { paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md },
  chip: { paddingHorizontal: SPACE.lg, paddingVertical: SPACE.sm, borderWidth: 1.5, minHeight: 44, justifyContent: 'center' },
  code: { fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.display, letterSpacing: 6, textAlign: 'center' },
});
