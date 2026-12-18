/**
 * The frame of a manager's screen (/manage-school…, spec 2026-12-04-school-manager-design.md §3):
 * the school's band and the states before there is a school to show — loading, a read
 * that failed (never "not a manager" when we could not tell), and not a manager. The
 * server is the judge (routes/school.ts answers 404); this only draws. Also the small
 * pieces the three screens share.
 */
import React, { createContext, useCallback, useContext, useRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { RevealFn } from '@/components/tour/TourTarget';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useMySchool } from '@/hooks/useMySchool';
import { useLightStatusBar } from '@/hooks/useLightStatusBar';
import { readableOn } from '@/services/readableColor';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { activityLine, isIdle, type ActivityCounts } from '@/services/schoolFollowUp';
import { Band } from '@/components/ui/Band';
import { BackButton } from '@/components/ui/BackButton';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { SPACE, TYPE } from '@/constants/theme';

/** Text on the brand band: `hero` stays deep in both schemes. */
const ON_BAND = '#FFFFFF';

/** How long a reveal waits for `measureLayout` to answer before giving up (as `measureInWindow`). */
const REVEAL_TIMEOUT_MS = 500;
/** One frame for the scroll to land before the overlay measures. */
const REVEAL_SETTLE_MS = 60;

const noReveal: RevealFn = () => {};
const ManagerRevealContext = createContext<RevealFn>(noReveal);

/**
 * Scrolls the manager page so a tour target is on screen before the overlay measures it.
 * Outside a `ManagerPage` it does nothing.
 */
export function useManagerReveal(): RevealFn {
  return useContext(ManagerRevealContext);
}

export function useManagerText() {
  const colors = useColors();
  const { isRTL, lang } = useLanguage();
  const align = isRTL ? 'right' : 'left';
  return {
    ar: lang === 'ar', lang: (lang === 'ar' ? 'ar' : 'en') as 'ar' | 'en', isRTL, row: (isRTL ? 'row-reverse' : 'row') as 'row' | 'row-reverse',
    body: { color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: align } as const,
    caption: { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, textAlign: align } as const,
    heading: { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg, textAlign: align } as const,
  };
}

export function Chip({ label, onPress, color, disabled }: { label: string; onPress: () => void; color: string; disabled?: boolean }) {
  const colors = useColors();
  return (
    <Pressable accessibilityRole="button" aria-disabled={!!disabled} disabled={disabled} onPress={onPress}
      style={[styles.chip, { borderRadius: colors.radius, borderColor: color, opacity: disabled ? 0.5 : 1 }]}>
      <Text style={{ color: readableOn(color, colors.card), fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.label }}>{label}</Text>
    </Pressable>
  );
}

/** A list as one card, rows parted by hairlines. */
export function ListCard({ rows }: { rows: React.ReactNode[] }) {
  const colors = useColors();
  return (
    <View style={[styles.list, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>
      {rows.map((r, i) => (
        <View key={i} style={[styles.listRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>{r}</View>
      ))}
    </View>
  );
}

/** A teacher's counts as label/number rows; idle is one grey line. No colours, no ranks. */
export function CountsBlock({ counts }: { counts: ActivityCounts }) {
  const { ar, lang, row, body, caption } = useManagerText();
  if (isIdle(counts)) return <Text style={caption}>{activityLine(counts, lang)}</Text>;
  const lines: [string, number][] = [
    [ar ? 'امتحانات نُشرت' : 'Exams published', counts.examsPublished],
    [ar ? 'واجبات أُرسلت' : 'Homework sent', counts.homeworkPosted],
    [ar ? 'مواد شاركها' : 'Materials shared', counts.materialsShared + counts.classResources],
    [ar ? 'خطط تدريس' : 'Teaching plans', counts.teachingPlans],
    [ar ? 'دقائق في التطبيق' : 'Minutes in the app', counts.minutes],
  ];
  return (
    <View style={{ gap: SPACE.xs }}>
      {lines.map(([label, n]) => (
        <View key={label} style={{ flexDirection: row, justifyContent: 'space-between' }}>
          <Text style={caption}>{label}</Text>
          <Text style={body}>{n}</Text>
        </View>
      ))}
    </View>
  );
}

export function ManagerPage({ title, children }: { title?: string; children: (school: { id: string; name: string }) => React.ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { ar, lang, isRTL, body } = useManagerText();
  const { data: me, loading, error, reload } = useMySchool();
  const school = me?.school && me.managesSchoolIds.includes(me.school.id) ? me.school : null;
  // The band is drawn only once there is a school to show; the plain states have a light top.
  useLightStatusBar(!!school);

  const scrollRef = useRef<ScrollView>(null);
  const contentRef = useRef<View>(null);
  const reveal = useCallback<RevealFn>(node => new Promise<void>(resolve => {
    const content = contentRef.current;
    if (!node || !content) return resolve();
    let settled = false;
    const finish = () => { if (!settled) { settled = true; clearTimeout(guard); resolve(); } };
    // A node that is not mounted under the content never calls back: give up without scrolling.
    const guard = setTimeout(finish, REVEAL_TIMEOUT_MS);
    try {
      node.measureLayout(content, (_x, y) => {
        if (settled) return;
        scrollRef.current?.scrollTo({ y: Math.max(0, y - SPACE.xl), animated: false });
        clearTimeout(guard);
        setTimeout(finish, REVEAL_SETTLE_MS);
      }, finish);
    } catch {
      finish();
    }
  }), []);

  const back = <BackButton color={colors.foreground} style={[styles.plainBack, { top: insets.top + SPACE.sm }, isRTL ? { right: SPACE.md } : { left: SPACE.md }]} />;
  if (loading && !me) {
    return <View style={[styles.center, { backgroundColor: colors.background }]}>{back}<ActivityIndicator color={colors.primary} /></View>;
  }
  if (!me && error) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background, gap: SPACE.md }]}>
        {back}
        <Text style={[body, { color: colors.destructive, textAlign: 'center' }]}>{schoolErrorMessage(error, lang)}</Text>
        <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} onPress={() => void reload()} color={colors.primary} />
      </View>
    );
  }
  if (!school) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        {back}
        <Text style={body}>{ar ? 'هذه الصفحة لمدير المدرسة فقط' : 'This page is for the school manager only'}</Text>
      </View>
    );
  }
  const align = isRTL ? 'right' : 'left';
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView ref={scrollRef} contentContainerStyle={{ paddingBottom: SPACE.hero }}>
        {/* The reveal measures a target against this view, so it is the scroll offset's frame. */}
        <View ref={contentRef} collapsable={false}>
          <Band color={colors.hero} motif="leaf" style={{ paddingTop: insets.top + SPACE.xl, paddingHorizontal: SPACE.xl, paddingBottom: SPACE.xl }}>
            <View style={styles.column}>
              <BackButton color={ON_BAND} style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start', marginBottom: SPACE.sm }} />
              <Text style={{ color: ON_BAND, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: align }}>{title ?? school.name}</Text>
              {title ? <Text style={{ color: 'rgba(255,255,255,0.78)', fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, textAlign: align }}>{school.name}</Text> : null}
            </View>
          </Band>
          <View style={[styles.column, { padding: SPACE.xl, gap: SPACE.xl }]}>
            <ManagerRevealContext.Provider value={reveal}>{children(school)}</ManagerRevealContext.Provider>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACE.page },
  column: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  plainBack: { position: 'absolute' },
  list: { borderWidth: 1 },
  listRow: { paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md },
  chip: { paddingHorizontal: SPACE.lg, paddingVertical: SPACE.sm, borderWidth: 1.5, minHeight: 44, justifyContent: 'center' },
});
