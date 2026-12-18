import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NotificationBell } from '@/components/ui/NotificationBell';
import { IqraaMark } from '@/components/ui/IqraaMark';
import { useTourTarget } from '@/components/tour/TourTarget';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { getMySchool, MY_SCHOOL_QUERY_KEY } from '@/services/school';
import { schoolWaitingLine, schoolWaitingTotal } from '@/services/schoolFollowUp';
import { ICON } from '@/constants/icons';
import { isTabActive, tabHref } from '@/services/tabRoute';
import type { TabEntry } from '@/app/(tabs)/_layout';
import { TYPE } from '@/constants/theme';

const SIDEBAR_WIDTH = 240;

function SidebarRow({ entry, active }: { entry: TabEntry; active: boolean }) {
  const colors = useColors();
  const { t } = useLanguage();
  const [hovered, setHovered] = useState(false);
  // The first-run tour points at this row as `nav-<name>` (a phone's tab bar is `tab-<name>`).
  const tourRef = useTourTarget(`nav-${entry.name}`);

  return (
    <Pressable
      ref={tourRef}
      onPress={() => router.push(tabHref(entry.name) as never)}
      accessibilityRole="tab"
      aria-selected={active}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[
        styles.row,
        {
          backgroundColor: active ? colors.selected : hovered ? colors.muted : 'transparent',
          borderRadius: colors.radius,
        },
      ]}
    >
      {entry.icon({ color: active ? colors.primary : colors.mutedForeground, focused: active })}
      <Text
        style={[
          styles.label,
          { color: active ? colors.primary : colors.foreground, fontFamily: active ? 'ReadexPro_600SemiBold' : 'ReadexPro_500Medium' },
        ]}
      >
        {t(entry.titleKey)}
      </Text>
      {entry.badge ? (
        <View style={[styles.badge, { backgroundColor: colors.destructive }]}>
          <Text style={styles.badgeText}>{entry.badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * «إدارة المدرسة» for a school's manager (spec §3 "Entry": a desktop sidebar row). The
 * count is what waits — a manager on the web gets no push. Not a tab: no `nav-` tour
 * target, and react-query rather than useMySchool, because the rail is not a screen.
 */
function ManageSchoolLink({ active }: { active: boolean }) {
  const colors = useColors();
  const { t, lang } = useLanguage();
  const { user } = useAuth();
  const { data } = useQuery({ queryKey: MY_SCHOOL_QUERY_KEY, queryFn: getMySchool, enabled: user?.role === 'teacher', staleTime: 60_000, refetchOnMount: 'always' });
  if (!data?.school || !data.managesSchoolIds.includes(data.school.id)) return null;
  const waiting = schoolWaitingTotal(data.waiting);
  const waitingLine = schoolWaitingLine(data.waiting, lang === 'ar' ? 'ar' : 'en');
  return (
    <Pressable onPress={() => router.push('/manage-school' as never)} accessibilityRole="link" accessibilityLabel={waitingLine ? `${t('manageSchoolTitle')} — ${waitingLine}` : t('manageSchoolTitle')}
      style={[styles.row, { backgroundColor: active ? colors.selected : 'transparent', borderRadius: colors.radius }]}>
      <Ionicons name="people-outline" size={ICON.lg} color={active ? colors.primary : colors.mutedForeground} />
      <Text style={[styles.label, { color: active ? colors.primary : colors.foreground, fontFamily: 'ReadexPro_500Medium' }]}>{t('manageSchoolTitle')}</Text>
      {waiting > 0 ? (
        <View style={[styles.badge, { backgroundColor: colors.destructive }]}><Text style={styles.badgeText}>{waiting >= 100 ? '99+' : waiting}</Text></View>
      ) : null}
    </Pressable>
  );
}

/**
 * «اقترح ميزة» — always visible at the foot of the rail on the website, so
 * a teacher with an idea does not have to know it lives under the profile tab.
 * Quieter than the nav rows above it: it is an invitation, not a destination.
 */
function SuggestFeatureLink({ active }: { active: boolean }) {
  const colors = useColors();
  const { t } = useLanguage();
  const [hovered, setHovered] = useState(false);
  const tint = active || hovered ? colors.primary : colors.mutedForeground;

  return (
    <Pressable
      onPress={() => router.push('/suggest-feature' as never)}
      accessibilityRole="link"
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[
        styles.suggest,
        {
          borderColor: active || hovered ? colors.primary + '55' : colors.border,
          backgroundColor: active ? colors.selected : 'transparent',
          borderRadius: colors.radius,
        },
      ]}
    >
      <Ionicons name="bulb-outline" size={20} color={tint} />
      <Text style={[styles.suggestLabel, { color: tint }]}>{t('suggestFeature')}</Text>
    </Pressable>
  );
}

export function WebSidebar({
  entries,
  lessonCard,
}: {
  entries: TabEntry[];
  /** The teacher's current-lesson card, above the nav; null for roles with no lesson to switch. */
  lessonCard?: React.ReactNode;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const { t, isRTL } = useLanguage();

  return (
    <View
      style={[
        styles.sidebar,
        {
          width: SIDEBAR_WIDTH,
          // White rail against the page's light-grey ground: on desktop the
          // brand and the nav read as chrome, and the thread beside them as
          // content. Both surfaces were the same grey before, so the window
          // was one flat sheet with a hairline down it.
          backgroundColor: colors.card,
          borderColor: colors.border,
          // The rail sits on the right in Arabic, so its seam is its left edge.
          ...(isRTL ? { borderLeftWidth: 1 } : { borderRightWidth: 1 }),
          paddingTop: insets.top + 16,
          paddingBottom: 16,
        },
      ]}
    >
      {/*
        The brand lives here on desktop, not over the thread. Every screen got
        its own centred logo band, which cost ~110px at the top of a window
        that already had a permanent nav rail to carry identity.
      */}
      <View style={styles.brand}>
        <IqraaMark size={30} tone="brand" />
        <Text style={[styles.brandWord, { color: colors.foreground, flex: 1 }]}>{t('appName')}</Text>
        <NotificationBell />
      </View>
      {entries
        .filter((entry) => entry.visible)
        .map((entry) => (
          <SidebarRow key={entry.name} entry={entry} active={isTabActive(pathname, entry.name)} />
        ))}
      <ManageSchoolLink active={pathname.startsWith('/manage-school') || pathname === '/school-settings'} />
      {/* Brand and nav first, the lesson being prepared last: it is context, not navigation. */}
      <View style={styles.footer}>
        {lessonCard}
        <SuggestFeatureLink active={pathname === '/suggest-feature'} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    paddingHorizontal: 12,
    gap: 4,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 14,
    paddingBottom: 18,
  },
  footer: { marginTop: 'auto', gap: 10 },
  suggest: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  suggestLabel: { fontSize: 14, fontFamily: 'ReadexPro_500Medium', flex: 1 },
  brandWord: { fontFamily: 'ReadexPro_700Bold', fontSize: 19 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  label: {
    fontSize: TYPE.body,
    flex: 1,
  },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: TYPE.dense, fontFamily: 'ReadexPro_700Bold', lineHeight: 17 },
});
