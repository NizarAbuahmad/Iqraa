/**
 * «اقترح طريقة تدريس» — pick a session goal and length, get 2-3 methods from a fixed, sourced library
 * (`services/teachingMethods.ts`), each with a button that opens a generator already set to that method.
 * Nothing here calls a model; the lesson arrives as `lessonId`/`topic` route params like every generator's.
 * Design: docs/superpowers/specs/2026-12-04-teaching-methods-advisor-design.md.
 */
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { SPACE, TYPE } from '@/constants/theme';
import { conceptOf } from '@/constants/icons';
import { ToolHeader } from '@/components/ui/ToolHeader';
import { Button } from '@/components/ui/Button';
import { useSurface } from '@/components/ui/Surface';
import { SegmentedControl } from '@/components/generator/SegmentedControl';
import { ChipGroup } from '@/components/generator/ChipGroup';
import { readableOn } from '@/services/readableColor';
import { trackEvent } from '@/services/analytics';
import { loadLessonPick, type HomeLessonPick } from '@/services/lessonContext';
import {
  METHOD_GOALS, SESSION_MINUTES, lessonIdFor, libraryTarget, openTarget, suggestMethods, whyLine,
  type MethodGoal, type TeachingMethod,
} from '@/services/teachingMethods';

const GOAL_KEY = {
  newConcept: 'tmGoalNew',
  practice: 'tmGoalPractice',
  review: 'tmGoalReview',
  apply: 'tmGoalApply',
} as const satisfies Record<MethodGoal, string>;

export default function TeachingMethodsScreen() {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const insets = useSafeAreaInsets();
  const topPad = insets.top + (insets.top === 0 ? 16 : 0);
  const surface = useSurface();
  const params = useLocalSearchParams<{ lessonId?: string; topic?: string; gradeIdx?: string; subjectIdx?: string }>();

  const accent = conceptOf('teaching-methods').color;
  const ink = readableOn(accent, colors.card);
  const align = isRTL ? 'right' : 'left';

  const [goalIdx, setGoalIdx] = useState(0);
  const [minutesIdx, setMinutesIdx] = useState(SESSION_MINUTES.length - 1);
  const [shown, setShown] = useState<TeachingMethod[] | null>(null);
  // The goal and length the list on screen was made for (the chips may move afterwards).
  const [shownFor, setShownFor] = useState<{ goal: MethodGoal; minutes: number } | null>(null);

  const goalOptions = METHOD_GOALS.map(g => ({ id: g, label: t(GOAL_KEY[g]) }));
  const minuteLabels = SESSION_MINUTES.map(m => `${m} ${t('min')}`);

  // Only what the caller carried: a lesson is a KB id, never re-derived from a title.
  const base: Record<string, string> = {};
  for (const k of ['lessonId', 'topic', 'gradeIdx', 'subjectIdx'] as const) {
    const v = params[k];
    if (typeof v === 'string' && v) base[k] = v;
  }
  // The Tools tab carries a topic and picker positions but no lesson id; read the id the teacher's stored pick
  // holds, and only when that pick is this topic (lessonIdFor fails closed).
  const [pick, setPick] = useState<HomeLessonPick | null>(null);
  useEffect(() => {
    if (params.lessonId) return;
    let live = true;
    loadLessonPick().then(p => { if (live) setPick(p); });
    return () => { live = false; };
  }, [params.lessonId]);
  const lessonId = lessonIdFor(base.lessonId, pick, base.topic);
  // The generators read `lessonId` the same way (carriedLessonTopic), so the resolved id goes on to them.
  if (lessonId) base.lessonId = lessonId;
  const why = whyLine(base.lessonId, lang === 'en' ? 'en' : 'ar');

  const suggest = () => {
    const goal = METHOD_GOALS[goalIdx]!;
    const minutes = SESSION_MINUTES[minutesIdx]!;
    setShown(suggestMethods(goal, minutes));
    setShownFor({ goal, minutes });
    trackEvent('teaching_methods_suggested', { goal, minutes, hasLesson: !!base.lessonId });
  };

  const build = (method: TeachingMethod) => {
    trackEvent('teaching_method_built', { method: method.id, opens: method.opens.tool });
    const target = openTarget(method, base, shownFor ?? undefined);
    router.push({ pathname: target.pathname as any, params: target.params });
  };

  const readMore = (method: TeachingMethod) => {
    const target = libraryTarget(method);
    if (!target) return;
    trackEvent('teaching_method_read_more', { method: method.id, article: target.params.id });
    router.push(target);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: SPACE.page + SPACE.xl, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
        keyboardShouldPersistTaps="handled"
      >
        <ToolHeader
          topPad={topPad}
          isRTL={isRTL}
          title={t('toolTeachingMethodsTitle')}
          subtitle={t('tmSubtitle')}
          concept="teaching-methods"
          sourceBadge={false}
        />

        <View style={styles.body}>
          {base.topic ? (
            <View style={[surface, styles.card]}>
              <Text style={[styles.lessonTitle, { color: colors.foreground, textAlign: align }]} numberOfLines={2}>
                {base.topic}
              </Text>
            </View>
          ) : (
            <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('tmNoLesson')}</Text>
          )}

          {/* Four long labels: a segmented control clipped them on a phone; chips wrap. */}
          <ChipGroup
            label={t('tmGoalLabel')}
            options={goalOptions}
            selected={new Set<MethodGoal>([METHOD_GOALS[goalIdx]!])}
            onToggle={id => setGoalIdx(METHOD_GOALS.indexOf(id))}
            single
            accent={accent}
          />
          <SegmentedControl label={t('tmMinutesLabel')} options={minuteLabels} index={minutesIdx} onChange={setMinutesIdx} accent={accent} />

          <Button label={t('tmSuggest')} onPress={suggest} fill={accent} fullWidth />

          {shown ? (
            <View style={styles.results}>
              <Text style={[styles.sectionTitle, { color: colors.foreground, textAlign: align }]}>{t('tmResultsTitle')}</Text>
              {shown.map(method => (
                <View key={method.id} style={[surface, styles.card]}>
                  <Text style={[styles.methodName, { color: ink, textAlign: align }]}>{t(method.nameKey)}</Text>
                  <Text style={[styles.steps, { color: colors.foreground, textAlign: align }]}>{t(method.stepsKey)}</Text>

                  {why ? (
                    <View style={styles.block}>
                      <Text style={[styles.blockLabel, { color: colors.mutedForeground, textAlign: align }]}>{t('tmWhy')}</Text>
                      <Text style={[styles.blockText, { color: colors.foreground, textAlign: align }]}>{why}</Text>
                    </View>
                  ) : null}

                  <View style={styles.block}>
                    <Text style={[styles.blockLabel, { color: colors.mutedForeground, textAlign: align }]}>{t('tmWhenNot')}</Text>
                    <Text style={[styles.blockText, { color: colors.foreground, textAlign: align }]}>{t(method.whenNotKey)}</Text>
                  </View>

                  <View style={styles.block}>
                    <Text style={[styles.blockLabel, { color: colors.mutedForeground, textAlign: align }]}>{t('tmSource')}</Text>
                    {/* Citations are Latin text inside Arabic copy: keep their own direction. */}
                    <Text style={[styles.cite, { color: colors.mutedForeground }]}>{method.source.cite}</Text>
                  </View>

                  <Button label={t('tmBuild')} onPress={() => build(method)} fill={accent} fullWidth />
                  {libraryTarget(method) ? (
                    <Button label={t('tmReadMore')} onPress={() => readMore(method)} variant="ghost" fullWidth />
                  ) : null}
                </View>
              ))}
              <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('tmCaveat')}</Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: SPACE.xl, gap: SPACE.lg },
  card: { padding: SPACE.lg, gap: SPACE.md, minHeight: 44 },
  results: { gap: SPACE.lg },
  lessonTitle: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg },
  sectionTitle: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg },
  methodName: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg },
  steps: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 26 },
  block: { gap: SPACE.xxs },
  blockLabel: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption },
  blockText: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.body },
  cite: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, textAlign: 'left', writingDirection: 'ltr' },
  note: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption },
});
