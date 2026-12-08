/**
 * The teacher's active grade, subject and lesson, opening the same
 * change-lesson sheet iQra chat already owns. Two layouts of one thing:
 * `bar` is a toolbar above the tab content on phones; `card` sits at the top
 * of the desktop sidebar, where the lesson reads as the workspace the nav
 * belongs to rather than a caption in the window's top edge. Before this the
 * bar was a 34px strip in card-on-card white — teachers did not see it as a
 * control, or at all.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getPickerGrades, getPickerSubjects } from '@/services/curriculumData';
import type { HomeLessonPick } from '@/services/lessonContext';
import type { TranslationKey } from '@/services/i18n';
import { TYPE } from '@/constants/theme';
import { useViewportWidth } from '@/hooks/useViewportWidth';

type Colors = {
  background: string;
  card: string;
  border: string;
  foreground: string;
  mutedForeground: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  radius: number;
};

type Props = {
  layout: 'bar' | 'card';
  pick: HomeLessonPick | null;
  lang: 'ar' | 'en';
  isRTL: boolean;
  colors: Colors;
  /** Only the bar sits under the status bar; the card is inside the sidebar's own inset. */
  topInset?: number;
  t: (k: TranslationKey) => string;
  onPress: () => void;
  /** Bar only: sits after the pill (the notification bell). */
  trailing?: React.ReactNode;
};

/** Below this window width the bar has no room for its decorative icon (390 px phones are narrow). */
const NARROW_BAR_WIDTH = 430;

export function GlobalLessonBar({ layout, pick, lang, isRTL, colors, topInset = 0, t, onPress, trailing }: Props) {
  const isAr = lang === 'ar';
  // On a phone the 14 px labels leave the subject/grade line no room next to
  // the decorative cap bubble, so a narrow bar drops the bubble, not the text.
  const width = useViewportWidth();
  const narrow = width < NARROW_BAR_WIDTH;
  const grade = pick?.gradeId ? getPickerGrades().find(g => g.id === pick.gradeId) : undefined;
  const subject = pick?.subjectId ? getPickerSubjects().find(s => s.id === pick.subjectId) : undefined;
  const gradeLabel = grade ? (isAr ? grade.nameAr : grade.name) : '';
  const subjectLabel = subject ? (isAr ? subject.nameAr : subject.name) : '';
  const topic = pick?.topic || t('setTeachingContext');
  const rowDir = isRTL ? 'row-reverse' as const : 'row' as const;
  const align = isRTL ? 'right' as const : 'left' as const;
  const onPrimary = colors.primaryForeground || '#fff';

  const changeButton = (
    <View style={[styles.changeBtn, { flexDirection: rowDir, backgroundColor: colors.primary }]}>
      <Ionicons name="swap-horizontal" size={14} color={onPrimary} />
      <Text numberOfLines={1} style={[styles.changeBtnText, { color: onPrimary }]}>
        {t('changeLesson')}
      </Text>
    </View>
  );

  if (layout === 'card') {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderRadius: colors.radius,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel={t('changeLesson')}
      >
        <View style={[styles.cardHeader, { flexDirection: rowDir }]}>
          <Ionicons name="school-outline" size={14} color={colors.primary} />
          <Text style={[styles.cardLabel, { color: colors.primary, textAlign: align, flex: 1 }]}>
            {t('teachingContextLabel')}
          </Text>
        </View>
        <Text numberOfLines={2} style={[styles.cardTopic, { color: colors.foreground, textAlign: align }]}>
          {topic}
        </Text>
        <Text numberOfLines={1} style={[styles.meta, { color: colors.mutedForeground, textAlign: align }]}>
          {[subjectLabel, gradeLabel].filter(Boolean).join(' • ') || t('jordanCurriculum')}
        </Text>
        {changeButton}
      </Pressable>
    );
  }

  return (
    <View
      style={[
        styles.barWrap,
        { paddingTop: topInset + 8, backgroundColor: colors.background, borderBottomColor: colors.border },
      ]}
    >
      <View style={{ flexDirection: rowDir, alignItems: 'center', gap: 6 }}>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.barPill,
          {
            flex: 1,
            flexDirection: rowDir,
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderRadius: colors.radius,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel={t('changeLesson')}
      >
        {narrow ? null : (
          <View style={[styles.iconBubble, { backgroundColor: colors.secondary }]}>
            <Ionicons name="school-outline" size={16} color={colors.primary} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[styles.meta, { color: colors.mutedForeground, textAlign: align }]}>
            {[subjectLabel, gradeLabel].filter(Boolean).join(' • ') || t('jordanCurriculum')}
          </Text>
          <Text numberOfLines={1} style={[styles.barTopic, { color: colors.foreground, textAlign: align }]}>
            {topic}
          </Text>
        </View>
        {changeButton}
      </Pressable>
      {trailing}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  barWrap: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  barPill: {
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
  },
  iconBubble: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barTopic: { fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body, lineHeight: 24 },
  card: {
    borderWidth: 1,
    padding: 12,
    gap: 6,
    marginBottom: 8,
  },
  cardHeader: { alignItems: 'center', gap: 6 },
  cardLabel: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption },
  cardTopic: { fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body, lineHeight: 22 },
  meta: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 20 },
  changeBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    flexShrink: 0,
    marginTop: 2,
  },
  changeBtnText: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption },
});
