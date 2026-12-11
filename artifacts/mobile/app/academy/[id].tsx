/**
 * One lesson of «أكاديمية إقرأ»: what the tool is for, the steps, the tips, and
 * «جرّبها الآن», which opens the real tool on the teacher's current lesson.
 * «جرّبها الآن» and «تمّ» both mark the lesson done; finishing the last one
 * celebrates once (on the crossing, `useAcademy().markDone`).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { ICON } from '@/constants/icons';
import { Surface } from '@/components/ui/Surface';
import { IconTile } from '@/components/ui/IconTile';
import { Button } from '@/components/ui/Button';
import { Celebrate } from '@/components/ui/Celebrate';
import { goBack } from '@/services/navigation';
import { trackEvent } from '@/services/analytics';
import { openExternal } from '@/services/externalLinks';
import { readableOn, textOn } from '@/services/readableColor';
import { HELP_VIDEOS, helpVideoPlayUrl } from '@/services/helpVideos';
import {
  ACADEMY_LESSONS,
  ACADEMY_TRACKS,
  academyLesson,
  academyLook,
  academyNavMode,
  academyTryHref,
  academyVideoUrl,
  nextAcademyLesson,
} from '@/services/academy';
import { useAcademy, useAcademyActiveLesson } from '@/hooks/useAcademy';

export default function AcademyLessonScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const { id } = useLocalSearchParams<{ id: string }>();
  const lesson = academyLesson(String(id ?? ''));
  const { progress, isDone, markDone } = useAcademy();
  const active = useAcademyActiveLesson();
  const [celebrate, setCelebrate] = useState(false);
  // «جرّبها الآن» that finished the course waits for the celebration, then opens the tool.
  const [afterCelebrate, setAfterCelebrate] = useState<{ pathname: string; params: Record<string, string> } | null>(null);
  // One action at a time: a second tap while «جرّبها الآن» or «تمّ» is saving does nothing.
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const align = isRTL ? 'right' : 'left';
  const row = isRTL ? 'row-reverse' : 'row';

  useEffect(() => {
    if (lesson) trackEvent('academy_lesson_opened', { id: lesson.id });
  }, [lesson?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const video = useMemo(() => (lesson?.videoId ? HELP_VIDEOS.find(v => v.id === lesson.videoId) ?? null : null), [lesson?.videoId]);

  if (!lesson) {
    return (
      <View style={[styles.missing, { backgroundColor: colors.background, paddingTop: insets.top + SPACE.xl }]}>
        <Text style={[styles.body, { color: colors.mutedForeground, textAlign: 'center' }]}>{t('academyNotFound')}</Text>
        <Button label={t('academyTitle')} variant="secondary" onPress={() => router.replace('/academy' as never)} />
      </View>
    );
  }

  const look = academyLook(lesson, colors.primary);
  const track = ACADEMY_TRACKS.find(tr => tr.id === lesson.track);
  const position = ACADEMY_LESSONS.indexOf(lesson) + 1;

  /** Marks this lesson done; true when that finished the course. */
  const finish = async (): Promise<boolean> => {
    const crossed = await markDone(lesson.id);
    if (crossed) setCelebrate(true);
    return crossed;
  };

  /** Runs one button's action; ignores taps while another is still saving. */
  const once = (action: () => Promise<void>) => async () => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      await action();
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const tryIt = once(async () => {
    trackEvent('academy_try_it', { id: lesson.id });
    if (!isDone(lesson.id)) trackEvent('academy_lesson_done', { id: lesson.id });
    const href = academyTryHref(lesson, active, lang as 'ar' | 'en');
    if (await finish()) setAfterCelebrate(href);
    else openHref(href);
  });

  const doneThenNext = once(async () => {
    if (!isDone(lesson.id)) trackEvent('academy_lesson_done', { id: lesson.id });
    const doneIds = new Set(ACADEMY_LESSONS.filter(l => l.id === lesson.id || isDone(l.id)).map(l => l.id));
    const crossed = await finish();
    if (crossed) return; // stay for the celebration; the list is one tap back
    const next = nextAcademyLesson(lesson.id, doneIds);
    if (next) router.replace({ pathname: '/academy/[id]', params: { id: next.id } });
    else goBack();
  });

  const nextAfter = nextAcademyLesson(lesson.id, new Set(ACADEMY_LESSONS.filter(l => l.id === lesson.id || isDone(l.id)).map(l => l.id)));
  // The bulb sits on the tip's muted row, so its contrast is measured against that row.
  const tipIcon = readableOn(colors.primary, colors.muted, 3);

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
            <IconTile icon={look.icon} glyph={look.glyph} color={look.color} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.kicker, { color: colors.mutedForeground, textAlign: align }]}>
                {`${t('academyTitle')} · ${track ? t(track.titleKey) : ''} · ${position}/${ACADEMY_LESSONS.length}`}
              </Text>
              <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground, textAlign: align }]}>
                {t(lesson.titleKey)}
              </Text>
            </View>
            {isDone(lesson.id) ? (
              <Ionicons
                name="checkmark-circle"
                size={ICON.xl}
                color={readableOn(colors.success, colors.card, 3)}
                accessibilityLabel={t('academyDoneA11y')}
              />
            ) : null}
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + SPACE.page }]}>
        <View style={[styles.column, styles.stack]}>
          <Text style={[styles.summary, { color: colors.foreground, textAlign: align }]}>{t(lesson.summaryKey)}</Text>

          <Surface style={styles.card}>
            <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.foreground, textAlign: align }]}>
              {t('academyStepsTitle')}
            </Text>
            {lesson.stepKeys.map((key, i) => (
              <View key={key} style={[styles.step, { flexDirection: row }]}>
                <View style={[styles.stepNum, { backgroundColor: look.color }]}>
                  <Text style={[styles.stepNumText, { color: textOn(look.color) }]}>{i + 1}</Text>
                </View>
                <Text style={[styles.body, { color: colors.foreground, textAlign: align, flex: 1 }]}>{t(key)}</Text>
              </View>
            ))}
          </Surface>

          <Surface style={styles.card}>
            <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.foreground, textAlign: align }]}>
              {t('academyTipsTitle')}
            </Text>
            {lesson.tipKeys.map(key => (
              <View key={key} style={[styles.tip, { flexDirection: row, backgroundColor: colors.muted }]}>
                <Ionicons name="bulb" size={ICON.lg} color={tipIcon} style={styles.tipIcon} />
                <Text style={[styles.body, { color: colors.foreground, textAlign: align, flex: 1 }]}>{t(key)}</Text>
              </View>
            ))}
          </Surface>

          {video ? (
            <Button
              label={t('academyWatchVideo')}
              variant="secondary"
              onPress={() => {
                trackEvent('help_video_opened', { id: video.id, role: 'teacher', surface: 'academy' });
                void openExternal(helpVideoPlayUrl(video));
              }}
            />
          ) : academyVideoUrl(lesson) ? (
            <Button
              label={t('academyWatchVideo')}
              variant="secondary"
              onPress={() => {
                trackEvent('academy_video_opened', { id: lesson.id });
                void openExternal(academyVideoUrl(lesson)!);
              }}
            />
          ) : null}

          <View style={styles.actions}>
            <Button label={t('academyTryIt')} onPress={() => void tryIt()} size="lg" fullWidth disabled={saving || afterCelebrate !== null} />
            <Button
              label={nextAfter ? t('academyDoneNext') : t('academyDoneLast')}
              variant="secondary"
              onPress={() => void doneThenNext()}
              fullWidth
              disabled={saving || afterCelebrate !== null}
            />
          </View>
          {progress ? (
            <Text style={[styles.progress, { color: colors.mutedForeground }]}>
              {progress.complete ? t('academyAllDone') : t('academyProgress', progress.done, progress.total)}
            </Text>
          ) : null}
        </View>
      </ScrollView>
      <Celebrate
        visible={celebrate}
        size="big"
        message={t('academyCelebrate')}
        onDone={() => {
          setCelebrate(false);
          if (afterCelebrate) {
            openHref(afterCelebrate);
            setAfterCelebrate(null);
          }
        }}
      />
    </View>
  );
}

/** Opens a «جرّبها الآن» target: home pops back to the tabs already under the Academy, the rest is pushed. */
function openHref(href: { pathname: string; params: Record<string, string> }) {
  if (academyNavMode(href.pathname) === 'dismissTo') router.dismissTo(href.pathname as never);
  else router.push({ pathname: href.pathname as never, params: href.params as never });
}

const styles = StyleSheet.create({
  missing: { flex: 1, alignItems: 'center', gap: SPACE.lg, padding: SPACE.xl },
  header: { paddingHorizontal: SPACE.xl, paddingBottom: SPACE.lg, borderBottomWidth: StyleSheet.hairlineWidth },
  headerRow: { alignItems: 'center', gap: SPACE.sm },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption },
  title: { fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title },
  scroll: { padding: SPACE.lg },
  column: { width: '100%', maxWidth: 760, alignSelf: 'center' },
  stack: { gap: SPACE.lg },
  summary: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.bodyLg, lineHeight: 28 },
  card: { padding: SPACE.lg, gap: SPACE.md },
  sectionTitle: { fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.bodyLg },
  step: { alignItems: 'flex-start', gap: SPACE.md },
  stepNum: { width: 28, height: 28, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.label },
  tip: { alignItems: 'flex-start', gap: SPACE.sm, padding: SPACE.md, borderRadius: RADIUS.md },
  tipIcon: { marginTop: 2 },
  body: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 24 },
  actions: { gap: SPACE.sm },
  progress: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, textAlign: 'center' },
});
