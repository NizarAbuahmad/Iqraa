/**
 * Profile → «أكاديمية إقرأ»: the course for teachers, track by track, with what this
 * account has finished on this device. A lesson opens `app/academy/[id].tsx`.
 * Teacher-only: `/academy` is not in `NON_TEACHER_ROUTES`, so the root layout sends
 * any other role away. Design: docs/superpowers/specs/2026-12-03-iqrra-academy-design.md.
 */
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { SPACE, TYPE } from '@/constants/theme';
import { ICON } from '@/constants/icons';
import { Surface } from '@/components/ui/Surface';
import { IconTile } from '@/components/ui/IconTile';
import { PressableScale } from '@/components/ui/PressableScale';
import { goBack } from '@/services/navigation';
import { readableOn } from '@/services/readableColor';
import { ACADEMY_TRACKS, academyLessonsIn, academyLook, type AcademyLesson } from '@/services/academy';
import { useAcademy } from '@/hooks/useAcademy';

export default function AcademyScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useLanguage();
  const { progress, isDone } = useAcademy();
  const align = isRTL ? 'right' : 'left';
  const row = isRTL ? 'row-reverse' : 'row';
  const share = progress && progress.total > 0 ? progress.done / progress.total : 0;

  const open = (lesson: AcademyLesson) => router.push({ pathname: '/academy/[id]', params: { id: lesson.id } });

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View
        style={[
          styles.header,
          { paddingTop: insets.top + (insets.top === 0 ? SPACE.md : SPACE.sm), backgroundColor: colors.card, borderBottomColor: colors.border },
        ]}
      >
        <View style={styles.column}>
          <View style={[styles.headerRow, { flexDirection: row }]}>
            <Pressable onPress={() => goBack()} hitSlop={8} style={styles.backBtn} accessibilityRole="button" accessibilityLabel={t('back')}>
              <Ionicons name={isRTL ? 'arrow-forward' : 'arrow-back'} size={ICON.xl} color={colors.foreground} />
            </Pressable>
            <IconTile icon="school-outline" color={colors.primary} size={36} />
            <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground, textAlign: align, flex: 1 }]}>
              {t('academyTitle')}
            </Text>
          </View>
          <Text style={[styles.subtitle, { color: colors.mutedForeground, textAlign: align }]}>{t('academySubtitle')}</Text>
          {progress ? (
            <View style={styles.progress}>
              <View
                style={[styles.track, { backgroundColor: colors.muted }]}
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: progress.total, now: progress.done }}
                accessibilityLabel={t('academyProgress', progress.done, progress.total)}
              >
                <View
                  style={[
                    styles.fill,
                    { backgroundColor: colors.primary, width: `${Math.round(share * 100)}%` },
                    isRTL ? { right: 0 } : { left: 0 },
                  ]}
                />
              </View>
              <Text style={[styles.progressText, { color: colors.mutedForeground, textAlign: align }]}>
                {progress.complete ? t('academyAllDone') : t('academyProgress', progress.done, progress.total)}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + SPACE.page }]}>
        <View style={[styles.column, styles.sections]}>
          {ACADEMY_TRACKS.map((track, ti) => (
            <View key={track.id} style={styles.section}>
              <Text accessibilityRole="header" style={[styles.trackTitle, { color: colors.foreground, textAlign: align }]}>
                {`${ti + 1}. ${t(track.titleKey)}`}
              </Text>
              <Surface style={styles.card}>
                {academyLessonsIn(track.id).map((lesson, i) => {
                  const look = academyLook(lesson, colors.primary);
                  const done = isDone(lesson.id);
                  return (
                    <PressableScale
                      key={lesson.id}
                      onPress={() => open(lesson)}
                      accessibilityLabel={`${t(lesson.titleKey)}${done ? `، ${t('academyDoneA11y')}` : ''}`}
                      style={[
                        styles.lessonRow,
                        { flexDirection: row },
                        i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                      ]}
                    >
                      <IconTile icon={look.icon} glyph={look.glyph} color={look.color} size={44} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.lessonTitle, { color: colors.foreground, textAlign: align }]}>{t(lesson.titleKey)}</Text>
                        <Text style={[styles.lessonMeta, { color: colors.mutedForeground, textAlign: align }]}>
                          {t('academyMinutes', lesson.minutes)}
                        </Text>
                      </View>
                      {done ? (
                        <Ionicons name="checkmark-circle" size={ICON.xl} color={readableOn(colors.success, colors.card, 3)} />
                      ) : (
                        <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.lg} color={colors.mutedForeground} />
                      )}
                    </PressableScale>
                  );
                })}
              </Surface>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: SPACE.xl, paddingBottom: SPACE.lg, borderBottomWidth: StyleSheet.hairlineWidth },
  headerRow: { alignItems: 'center', gap: SPACE.sm },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title },
  subtitle: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 23, marginTop: SPACE.xs },
  progress: { marginTop: SPACE.md, gap: SPACE.xs },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, bottom: 0, borderRadius: 4 },
  progressText: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption },
  body: { padding: SPACE.lg },
  // The same reading column as the FAQ and «ما الجديد».
  column: { width: '100%', maxWidth: 760, alignSelf: 'center' },
  sections: { gap: SPACE.xl },
  section: { gap: SPACE.sm },
  trackTitle: { fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.bodyLg },
  card: { paddingHorizontal: SPACE.md },
  lessonRow: { alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, minHeight: 64 },
  lessonTitle: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body },
  lessonMeta: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, marginTop: 2 },
});
