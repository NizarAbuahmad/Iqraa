/**
 * Users & blocking — search every account, see who is suspended, block or
 * unblock. Blocking is the existing suspension (the API 403s every route but
 * /auth/me and account deletion); unblocking reuses moderation's unsuspend.
 *
 * Role-gated client-side like `admin/dashboard.tsx`; the real enforcement is
 * server-side. Strings inline, as on the other admin screens.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { apiJson } from '@/services/apiClient';
import { confirm } from '@/services/confirm';
import { LEGAL_CONTACT_EMAIL } from '@/constants/legal';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { DateRange, EMPTY_RANGE, type Range } from '@/components/admin/DateRange';
import { FilterChip } from '@/components/admin/widgets';
import { BackButton } from '@/components/ui/BackButton';
import { TYPE } from '@/constants/theme';
import {
  channelOf, cohortForRange, isNewUser, newUsersFrom, parseNewUsersParam, rangeForCohort, usersListQuery,
  type ChannelFilter, type CohortFilter,
} from '@/services/adminUsers';

const ACCENT = '#4F46E5';
const ADMIN_ROLES = ['school_admin', 'system_admin'];

type UserRow = {
  id: string;
  firstName: string;
  lastName: string;
  /** Null for a parent or student who signed up from a teacher's code. */
  email: string | null;
  role: string;
  google: boolean;
  signupPlatform: string | null;
  signupReferrer: string | null;
  createdAt: string;
  lastLogin: string | null;
  suspendedAt: string | null;
  suspendedReason: string;
  schoolName: string | null;
  monthSpendUsd: number;
  /** This account's own monthly AI allowance; null = the role default. */
  aiBudgetUsd: number | null;
  /** Last Amman day (YYYY-MM-DD) that limit applies; null = no end date. */
  aiBudgetUntil: string | null;
};

/** [value, Arabic, English] for each chip row. */
const CHANNELS: [ChannelFilter, string, string][] = [
  ['all', 'الكل', 'All'],
  ['web', 'ويب', 'Web'],
  ['app', 'تطبيق', 'App'],
  ['unknown', 'غير معروف', 'Unknown'],
];
const COHORTS: [CohortFilter, string, string][] = [
  ['all', 'الجميع', 'Everyone'],
  ['new', 'جدد', 'New'],
  ['returning', 'عائدون', 'Returning'],
];

/** What the blocked person is shown — written to them, editable per block. */
const DEFAULT_REASON =
  `Your account has been suspended. Contact ${LEGAL_CONTACT_EMAIL} if you think this is a mistake.`;

/**
 * A small label. Outlined and tinted by default; `solid` fills it, which is how
 * «جديد» stays apart from the channel labels even where their hues sit close.
 * The words carry the meaning, the colour only helps the eye find it.
 */
function Pill({ label, color, solid, icon, radius }: { label: string; color: string; solid?: boolean; icon: keyof typeof Ionicons.glyphMap; radius: number }) {
  const fg = solid ? '#fff' : color;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius, borderWidth: 1, borderColor: color, backgroundColor: solid ? color : `${color}1F` }}>
      <Ionicons name={icon} size={14} color={fg} />
      <Text style={{ color: fg, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.micro, lineHeight: 18 }}>{label}</Text>
    </View>
  );
}

/** Web, the app (with which store platform), or unknown — one colour each. */
function ChannelPill({ platform, ar, colors }: { platform: string | null; ar: boolean; colors: any }) {
  const channel = channelOf(platform);
  if (channel === 'web') return <Pill label={ar ? 'ويب' : 'Web'} color={colors.info} icon="globe-outline" radius={colors.radius} />;
  if (channel === 'mobile') return <Pill label={`${ar ? 'تطبيق' : 'App'} · ${platform}`} color={colors.primary} icon="phone-portrait-outline" radius={colors.radius} />;
  return <Pill label={ar ? 'غير معروف' : 'Unknown'} color={colors.mutedForeground} icon="help-circle-outline" radius={colors.radius} />;
}

export default function AdminUsersScreen() {
  const colors = useColors();
  const today = new Date().toISOString().slice(0, 10);
  const insets = useSafeAreaInsets();
  const { isRTL, lang } = useLanguage();
  const ar = lang === 'ar';
  const { user, isLoading: authLoading } = useAuth();
  const isAdmin = !!user && ADMIN_ROLES.includes(user.role);
  // Only a system_admin may change how much one account may spend (the API agrees).
  const canSetBudget = user?.role === 'system_admin';

  const [q, setQ] = useState('');
  const [onlySuspended, setOnlySuspended] = useState(false);
  // The dashboard's «جدد» tile links here with ?new=1: open on the new window, which
  // is the «٧ أيام» chip (dayAgo(6)) so that chip lights up.
  const params = useLocalSearchParams<{ new?: string | string[] }>();
  const [range, setRangeState] = useState<Range>(() => (parseNewUsersParam(params.new) ? { from: newUsersFrom(today), to: '' } : EMPTY_RANGE));
  const [channel, setChannel] = useState<ChannelFilter>('all');
  const [cohort, setCohortState] = useState<CohortFilter>(() => (parseNewUsersParam(params.new) ? 'new' : 'all'));
  // New and returning only mean something against a start day: picking one opens the
  // new-user window if there is none, and clearing the start day drops it.
  const setCohort = (c: CohortFilter) => { setCohortState(c); setRangeState(r => rangeForCohort(c, r, today)); };
  const setRange = (r: Range) => { setRangeState(r); setCohortState(c => cohortForRange(r, c)); };
  const [items, setItems] = useState<UserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [blocking, setBlocking] = useState<{ id: string; reason: string } | null>(null);
  const [budgetEdit, setBudgetEdit] = useState<{ id: string; value: string; until: string } | null>(null);
  const load = useCallback(async (offset: number) => {
    const query = usersListQuery({ q, onlySuspended, range, channel, cohort, offset });
    const res = await apiJson<{ items: UserRow[]; total: number }>(`/admin/users?${query}`);
    setItems(cur => (offset === 0 ? res.items : [...cur, ...res.items]));
    setTotal(res.total);
  }, [q, onlySuspended, range, channel, cohort]);

  useEffect(() => {
    if (!isAdmin) return;
    setLoading(true);
    setError('');
    // Debounced so typing a search doesn't fire a request per keystroke.
    const t = setTimeout(() => {
      load(0)
        .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
        .finally(() => setLoading(false));
    }, 300);
    return () => clearTimeout(t);
  }, [isAdmin, load]);

  const run = async (id: string, fn: () => Promise<unknown>) => {
    setBusyId(id);
    setError('');
    try {
      await fn();
      await load(0);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  };

  const block = async (u: UserRow, reason: string) => {
    const name = `${u.firstName} ${u.lastName}`.trim() || u.email || u.id;
    const ok = await confirm({
      title: ar ? `حظر ${name}؟` : `Block ${name}?`,
      message: ar ? 'يفقد الدخول فورًا، ويمكن التراجع عن ذلك.' : 'They lose access immediately. This can be undone.',
      confirmLabel: ar ? 'حظر' : 'Block',
      cancelLabel: ar ? 'إلغاء' : 'Cancel',
      destructive: true,
    });
    if (!ok) return;
    setBlocking(null);
    await run(u.id, () => apiJson(`/admin/users/${u.id}/suspend`, { method: 'POST', body: JSON.stringify({ reason }) }));
  };

  const unblock = async (u: UserRow) => {
    const ok = await confirm({
      title: ar ? `رفع الحظر عن ${u.email ?? `${u.firstName} ${u.lastName}`.trim()}؟` : `Unblock ${u.email ?? `${u.firstName} ${u.lastName}`.trim()}?`,
      confirmLabel: ar ? 'رفع الحظر' : 'Unblock',
      cancelLabel: ar ? 'إلغاء' : 'Cancel',
    });
    if (ok) await run(u.id, () => apiJson(`/moderation/users/${u.id}/unsuspend`, { method: 'POST' }));
  };

  const saveBudget = async (u: UserRow, usd: number | null, until: string | null = null) => {
    setBudgetEdit(null);
    await run(u.id, () => apiJson(`/admin/users/${u.id}/ai-budget`, { method: 'PUT', body: JSON.stringify({ usd, until }) }));
  };

  if (authLoading) {
    return <View style={[styles.center, { backgroundColor: colors.background }]}><ActivityIndicator color={ACCENT} /></View>;
  }
  if (!isAdmin) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold' }}>{ar ? 'هذه الصفحة للإدارة فقط' : 'This page is for admins only'}</Text>
      </View>
    );
  }

  const align = isRTL ? 'right' : 'left';
  const date = (s: string | null) => (s ? new Date(s).toLocaleDateString() : '—');

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 60, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}>
        <View style={[styles.header, { paddingTop: insets.top + 20, backgroundColor: ACCENT }]}>
          <BackButton color="#fff" style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start', marginBottom: 8 }} />
          <Text style={{ color: '#fff', fontFamily: 'ReadexPro_700Bold', fontSize: 20, textAlign: align }}>
            {ar ? 'المستخدمون والحظر' : 'Users & blocking'}
          </Text>
        </View>

        <View style={{ margin: 20, gap: 10 }}>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8, alignItems: 'center' }}>
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder={ar ? 'ابحث بالاسم أو البريد' : 'Search name or email'}
              placeholderTextColor={colors.mutedForeground}
              // minWidth 0: a web <input> will not shrink below its default ~20 characters,
              // which pushed «المحظورون فقط» off a 360px screen.
              style={[styles.input, { flex: 1, minWidth: 0, borderColor: colors.border, borderRadius: colors.radius, color: colors.foreground, textAlign: align }]}
            />
            <Pressable
              onPress={() => setOnlySuspended(v => !v)}
              style={[styles.chip, { borderRadius: colors.radius, backgroundColor: onlySuspended ? ACCENT : colors.card, borderColor: onlySuspended ? ACCENT : colors.controlBorder }]}
            >
              <Text style={{ color: onlySuspended ? '#fff' : colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>
                {ar ? 'المحظورون فقط' : 'Blocked only'}
              </Text>
            </Pressable>
          </View>
          <View style={[styles.filterRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Text style={[styles.filterLabel, { color: colors.mutedForeground }]}>{ar ? 'انضم عبر' : 'Joined via'}</Text>
            {CHANNELS.map(([value, a, e]) => (
              <FilterChip key={value} label={ar ? a : e} active={channel === value} onPress={() => setChannel(value)} colors={colors} />
            ))}
          </View>
          <View style={[styles.filterRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Text style={[styles.filterLabel, { color: colors.mutedForeground }]}>{ar ? 'المستخدمون' : 'Users'}</Text>
            {COHORTS.map(([value, a, e]) => (
              <FilterChip key={value} label={ar ? a : e} active={cohort === value} onPress={() => setCohort(value)} colors={colors} />
            ))}
          </View>
          <DateRange value={range} onChange={setRange} ar={ar} isRTL={isRTL} colors={colors} />
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 18, textAlign: align }}>
            {cohort === 'returning'
              ? (ar ? 'عائدون: حساباتهم أقدم من هذه الفترة، وعادوا خلالها — سجّلوا الدخول، أو أنشؤوا محتوى بالذكاء الاصطناعي، أو حفظوا مادة.' : 'Returning: accounts made before this period that came back during it — signed in, generated with AI, or saved a material.')
              : cohort === 'new'
                ? (ar ? 'جدد: أنشؤوا حساباتهم خلال هذه الفترة.' : 'New: accounts made during this period.')
                : (ar ? 'الفترة هنا تاريخ إنشاء الحساب.' : 'The period is when the account was made.')}
          </Text>
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 12, textAlign: align }}>
            {ar ? `${total} حساب` : `${total} accounts`}
          </Text>
          {!!error && <Text style={{ color: colors.destructive, fontFamily: 'Almarai_400Regular', textAlign: align }}>{error}</Text>}

          {loading ? <ActivityIndicator color={ACCENT} /> : items.map(u => {
            const isAdminRow = ADMIN_ROLES.includes(u.role);
            return (
              <View key={u.id} style={[styles.card, { backgroundColor: colors.card, borderColor: u.suspendedAt ? colors.destructive : colors.border, borderRadius: colors.radius }]}>
                <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 14, textAlign: align }}>
                        {`${u.firstName} ${u.lastName}`.trim() || '—'} · <Text style={{ color: colors.mutedForeground }}>{u.role}</Text>
                      </Text>
                      {isNewUser(u.createdAt, today) && <Pill label={ar ? 'جديد' : 'New'} color={ACCENT} solid icon="sparkles" radius={colors.radius} />}
                    </View>
                    <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 12, lineHeight: 19, textAlign: align }}>
                      {u.email ?? (ar ? 'بلا بريد' : 'no email')} · {u.google ? 'Google' : u.email ? (ar ? 'كلمة مرور' : 'password') : (ar ? 'رمز دخول' : 'login code')}
                    </Text>
                    <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 12, lineHeight: 18, textAlign: align }}>
                      {ar ? 'انضم' : 'Joined'} {date(u.createdAt)} · {ar ? 'آخر دخول' : 'Last login'} {date(u.lastLogin)} · AI ${u.monthSpendUsd.toFixed(3)}
                      {u.aiBudgetUsd != null
                        ? ` / $${u.aiBudgetUsd} ${ar ? '(حد خاص' : '(own limit'}${u.aiBudgetUntil ? (ar ? ` حتى ${u.aiBudgetUntil}` : ` until ${u.aiBudgetUntil}`) : ''})`
                        : ''}
                    </Text>
                    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 12, lineHeight: 18 }}>
                        {ar ? 'انضم عبر' : 'Joined via'}
                      </Text>
                      <ChannelPill platform={u.signupPlatform} ar={ar} colors={colors} />
                      {!!u.signupReferrer && (
                        <Text numberOfLines={1} style={{ flexShrink: 1, color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 12, lineHeight: 18 }}>
                          {`← ${u.signupReferrer}`}
                        </Text>
                      )}
                    </View>
                    {u.role === 'teacher' && (
                      <Text numberOfLines={1} style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 18, textAlign: align }}>
                        {ar ? 'المدرسة' : 'School'}: {u.schoolName ?? (ar ? 'غير مرتبط' : 'not linked')}
                      </Text>
                    )}
                    {!!u.suspendedAt && (
                      <Text style={{ color: colors.destructive, fontFamily: 'Almarai_400Regular', fontSize: 12, lineHeight: 18, textAlign: align }}>
                        {ar ? 'محظور منذ' : 'Blocked since'} {date(u.suspendedAt)}{u.suspendedReason ? ` — ${u.suspendedReason}` : ''}
                      </Text>
                    )}
                  </View>
                  {busyId === u.id ? <ActivityIndicator color={ACCENT} /> : isAdminRow ? null : u.suspendedAt ? (
                    <Pressable onPress={() => unblock(u)} style={[styles.chip, { borderRadius: colors.radius, borderColor: ACCENT }]}>
                      <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>{ar ? 'رفع الحظر' : 'Unblock'}</Text>
                    </Pressable>
                  ) : (
                    <Pressable onPress={() => setBlocking({ id: u.id, reason: DEFAULT_REASON })} style={[styles.chip, { borderRadius: colors.radius, borderColor: colors.destructive }]}>
                      <Text style={{ color: colors.destructive, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>{ar ? 'حظر' : 'Block'}</Text>
                    </Pressable>
                  )}
                </View>
                {canSetBudget && busyId !== u.id && budgetEdit?.id !== u.id && (
                  <Pressable
                    onPress={() => setBudgetEdit({ id: u.id, value: u.aiBudgetUsd != null ? String(u.aiBudgetUsd) : '', until: u.aiBudgetUntil ?? '' })}
                    style={[styles.chip, { alignSelf: isRTL ? 'flex-end' : 'flex-start', borderRadius: colors.radius, borderColor: ACCENT }]}
                  >
                    <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption }}>{ar ? 'حد الذكاء الاصطناعي الشهري' : 'Monthly AI limit'}</Text>
                  </Pressable>
                )}
                {budgetEdit?.id === u.id && (() => {
                  const usd = Number(budgetEdit.value);
                  const until = budgetEdit.until.trim();
                  // The server checks the date is real and not past; this only catches the shape.
                  const untilOk = until === '' || /^\d{4}-\d{2}-\d{2}$/.test(until);
                  const valid = budgetEdit.value.trim() !== '' && Number.isFinite(usd) && usd > 0 && usd <= 100 && untilOk;
                  return (
                    <View style={{ gap: 8 }}>
                      <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, textAlign: align }}>
                        {ar ? 'الحد الشهري لهذا الحساب بالدولار (حتى 100). «الافتراضي» يعيده إلى حد دوره.' : "This account's monthly limit in USD (up to 100). Default returns it to its role's limit."}
                      </Text>
                      <TextInput
                        value={budgetEdit.value}
                        onChangeText={value => setBudgetEdit({ ...budgetEdit, value })}
                        keyboardType="decimal-pad"
                        placeholder="15"
                        placeholderTextColor={colors.mutedForeground}
                        style={[styles.input, { borderColor: colors.border, borderRadius: colors.radius, color: colors.foreground, textAlign: align }]}
                      />
                      <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, textAlign: align }}>
                        {ar ? 'ينتهي بعد يوم (اختياري، YYYY-MM-DD) — بعده يعود الحد الافتراضي وحده:' : 'Ends after (optional, YYYY-MM-DD) — then the default returns by itself:'}
                      </Text>
                      <TextInput
                        value={budgetEdit.until}
                        onChangeText={until => setBudgetEdit({ ...budgetEdit, until })}
                        placeholder="2026-12-31"
                        placeholderTextColor={colors.mutedForeground}
                        autoCapitalize="none"
                        style={[styles.input, { borderColor: untilOk ? colors.border : colors.destructive, borderRadius: colors.radius, color: colors.foreground, textAlign: align }]}
                      />
                      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8, flexWrap: 'wrap' }}>
                        <Pressable
                          disabled={!valid}
                          onPress={() => saveBudget(u, usd, until || null)}
                          style={[styles.chip, { borderRadius: colors.radius, backgroundColor: ACCENT, borderColor: ACCENT, opacity: valid ? 1 : 0.5 }]}
                        >
                          <Text style={{ color: '#fff', fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption }}>{ar ? 'حفظ' : 'Save'}</Text>
                        </Pressable>
                        {u.aiBudgetUsd != null && (
                          <Pressable onPress={() => saveBudget(u, null)} style={[styles.chip, { borderRadius: colors.radius, borderColor: ACCENT }]}>
                            <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption }}>{ar ? 'الافتراضي' : 'Default'}</Text>
                          </Pressable>
                        )}
                        <Pressable onPress={() => setBudgetEdit(null)} style={[styles.chip, { borderRadius: colors.radius, borderColor: colors.border }]}>
                          <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption }}>{ar ? 'إلغاء' : 'Cancel'}</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })()}
                {blocking?.id === u.id && (
                  <View style={{ gap: 8 }}>
                    <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 12, textAlign: align }}>
                      {ar ? 'الرسالة التي سيراها صاحب الحساب:' : 'Message the account owner will see:'}
                    </Text>
                    <TextInput
                      value={blocking.reason}
                      onChangeText={reason => setBlocking({ id: u.id, reason })}
                      multiline
                      style={[styles.input, { minHeight: 60, borderColor: colors.border, borderRadius: colors.radius, color: colors.foreground, textAlign: align }]}
                    />
                    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }}>
                      <Pressable onPress={() => block(u, blocking.reason)} style={[styles.chip, { borderRadius: colors.radius, backgroundColor: colors.destructive, borderColor: colors.destructive }]}>
                        <Text style={{ color: '#fff', fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>{ar ? 'تأكيد الحظر' : 'Block'}</Text>
                      </Pressable>
                      <Pressable onPress={() => setBlocking(null)} style={[styles.chip, { borderRadius: colors.radius, borderColor: colors.border }]}>
                        <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>{ar ? 'إلغاء' : 'Cancel'}</Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>
            );
          })}

          {!loading && items.length < total && (
            <Pressable onPress={() => { void load(items.length).catch(() => {}); }} style={{ alignItems: 'center', padding: 14 }}>
              <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>{ar ? 'تحميل المزيد' : 'Load more'}</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  header: { paddingHorizontal: 20, paddingBottom: 20 },
  card: { padding: 12, borderWidth: 1, gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderWidth: 1.5 },
  filterRow: { flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  filterLabel: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption },
  input: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9, fontFamily: 'Almarai_400Regular', fontSize: 13 },
});
