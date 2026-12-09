/**
 * Today's lesson as the hero of Create (bold direction, 2026-12-09): a full-bleed
 * deep-teal block with a faded period numeral behind an oversized lesson title,
 * the amber «الآن» pill when a period is on now, and two actions — Start class
 * (a white pill) and Change lesson (outlined).
 *
 * One drawing for both layouts: the phone passes its `insets.top` (the hero sits
 * under the status bar; the screen calls `useLightStatusBar()`), the desktop
 * workspace passes 0 and `wide`. What it says comes from `useTodayLesson()`, which
 * both layouts share, so they cannot name two lessons; only the look is here.
 *
 * Solid fills only, the same in light and dark mode (`services/todayHero.ts`).
 */
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import type { TodayLesson } from '@/hooks/useTodayLesson';
import { ICON } from '@/constants/icons';
import { SPACE, TYPE } from '@/constants/theme';
import { PressableScale } from '@/components/ui/PressableScale';
import { JordanFlag } from '@/components/ui/JordanFlag';
import { AiSourceBadge } from '@/components/ui/AiSourceBadge';
import { NotificationBell } from '@/components/ui/NotificationBell';
import { TourTarget, type RevealFn } from '@/components/tour/TourTarget';
import { todayLabel } from '@/services/dateLabels';
import { greetingKey } from '@/services/greeting';
import { HERO, HERO_NUMERAL_SIZE, heroNumeral, heroPill, heroTitleLine, heroTitleSize } from '@/services/todayHero';

const GHOST_BORDER = 'rgba(255,255,255,0.55)';
const QUIET_PILL = 'rgba(255,255,255,0.16)';

export function TodayHero({
  today,
  topInset,
  wide = false,
  showBell = false,
  reveal,
}: {
  today: TodayLesson;
  /** The status-bar inset the hero pays itself (0 on desktop). */
  topInset: number;
  /** Desktop: more air at the sides, the buttons no wider than their labels. */
  wide?: boolean;
  /** The notification bell, in the corner (the phone's Create has no bar above it). */
  showBell?: boolean;
  /** Phone only: scroll the lesson into view when the tour rings it (the desktop hero is outside the scroll column). */
  reveal?: RevealFn;
}) {
  const { t, lang, isRTL } = useLanguage();
  const { user } = useAuth();
  const { topic, periodLine, next, gradeLabel, subjectLabel, startingClass } = today;

  const rowDir = isRTL ? 'row-reverse' as const : 'row' as const;
  const align = isRTL ? 'right' as const : 'left' as const;
  const pill = heroPill(next, periodLine);
  const numeral = heroNumeral(next?.periodNumber, lang as 'ar' | 'en');
  const size = heroTitleSize(topic || t('homeNoLesson'));
  const side = wide ? 32 : SPACE.xxl;

  return (
    <View style={[styles.hero, { paddingTop: topInset + (wide ? SPACE.xxl : SPACE.lg), paddingHorizontal: side, paddingBottom: wide ? 36 : 32 }]}>
      {numeral ? (
        <Text
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.numeral}
        >
          {numeral}
        </Text>
      ) : null}

      <View style={[styles.topRow, { flexDirection: rowDir }]}>
        <Text numberOfLines={1} style={[styles.greeting, { textAlign: align }]}>
          {t(greetingKey(new Date().getHours()), user?.firstName ?? '')}
        </Text>
        {showBell ? <NotificationBell onDark /> : null}
      </View>
      <View style={[styles.dateRow, { flexDirection: rowDir }]}>
        <Text style={styles.date}>{todayLabel(lang as 'ar' | 'en')}</Text>
        <AiSourceBadge onDark isRTL={isRTL} />
      </View>

      {/* The first-run tour rings the lesson and the two buttons that act on it. */}
      <TourTarget id="today-lesson" reveal={reveal} style={styles.lesson}>
        {pill ? (
          <View
            style={[
              styles.pill,
              pill === 'now' ? { backgroundColor: HERO.nowFill } : { backgroundColor: QUIET_PILL },
              { flexDirection: rowDir, alignSelf: isRTL ? 'flex-end' : 'flex-start' },
            ]}
          >
            {pill === 'next' ? <Ionicons name="time-outline" size={ICON.sm} color={HERO.text} /> : null}
            <Text numberOfLines={1} style={[styles.pillText, { color: pill === 'now' ? HERO.nowText : HERO.text }]}>
              {periodLine}
            </Text>
          </View>
        ) : null}

        <Text
          accessibilityRole="header"
          style={[styles.title, { fontSize: size, lineHeight: heroTitleLine(size), textAlign: align }]}
        >
          {topic || t('homeNoLesson')}
        </Text>

        <View style={[styles.crumbRow, { flexDirection: rowDir }]}>
          <JordanFlag width={17} />
          <Text style={[styles.crumb, { textAlign: align }]}>
            {[subjectLabel, gradeLabel].filter(Boolean).join(' • ')}
          </Text>
        </View>
        {!topic ? <Text style={[styles.hint, { textAlign: align }]}>{t('homeNoLessonHint')}</Text> : null}

        <View style={[styles.buttons, { flexDirection: rowDir }]}>
          <PressableScale
            onPress={today.startClass}
            disabled={!topic || startingClass}
            accessibilityLabel={t('startClass')}
            style={[styles.primary, { opacity: !topic ? 0.45 : 1, flexDirection: rowDir }]}
          >
            {startingClass ? <ActivityIndicator size="small" color={HERO.fill} /> : <Ionicons name="tv-outline" size={ICON.lg} color={HERO.fill} />}
            <Text style={styles.primaryText}>{t('startClass')}</Text>
          </PressableScale>
          <PressableScale onPress={today.openLessonPicker} accessibilityLabel={t('changeLesson')} style={[styles.ghost, { flexDirection: rowDir }]}>
            <Ionicons name="swap-horizontal" size={ICON.lg} color={HERO.text} />
            <Text style={styles.ghostText}>{t('changeLesson')}</Text>
          </PressableScale>
        </View>
      </TourTarget>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: HERO.fill,
    borderBottomLeftRadius: HERO.radius,
    borderBottomRightRadius: HERO.radius,
    overflow: 'hidden',
  },
  // The period numeral, 7% white behind the title; it is a graphic, not content.
  numeral: {
    position: 'absolute',
    left: -18,
    top: 24,
    fontSize: HERO_NUMERAL_SIZE,
    lineHeight: HERO_NUMERAL_SIZE + 20,
    color: 'rgba(255,255,255,0.07)',
    fontFamily: 'ReadexPro_700Bold',
    pointerEvents: 'none',
  },
  topRow: { alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: SPACE.md },
  greeting: { flex: 1, color: HERO.text, fontSize: TYPE.title, lineHeight: 28, fontFamily: 'ReadexPro_700Bold' },
  dateRow: { alignItems: 'center', gap: SPACE.sm, flexWrap: 'wrap' },
  date: { color: HERO.muted, fontSize: TYPE.caption, lineHeight: 21, fontFamily: 'Almarai_400Regular' },

  lesson: { marginTop: SPACE.xl, gap: SPACE.sm },
  pill: { alignItems: 'center', gap: SPACE.xs, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6, maxWidth: '100%' },
  pillText: { fontSize: TYPE.caption, fontFamily: 'ReadexPro_600SemiBold' },
  title: { color: HERO.text, fontFamily: 'ReadexPro_700Bold', marginTop: SPACE.xs },
  crumbRow: { alignItems: 'center', gap: SPACE.sm },
  crumb: { color: HERO.muted, fontSize: TYPE.body, lineHeight: 24, fontFamily: 'Almarai_400Regular' },
  hint: { color: HERO.muted, fontSize: TYPE.body, lineHeight: 24, fontFamily: 'Almarai_400Regular' },

  buttons: { gap: 10, marginTop: SPACE.lg, flexWrap: 'wrap' },
  primary: {
    minHeight: 52,
    paddingHorizontal: 26,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.sm,
  },
  primaryText: { color: HERO.fill, fontSize: TYPE.bodyLg, fontFamily: 'ReadexPro_700Bold' },
  ghost: {
    minHeight: 52,
    paddingHorizontal: 20,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: GHOST_BORDER,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.sm,
  },
  ghostText: { color: HERO.text, fontSize: TYPE.body, fontFamily: 'ReadexPro_500Medium' },
});
