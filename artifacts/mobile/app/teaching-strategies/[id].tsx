/**
 * One article of the teaching-strategies library: when to use the strategy, its
 * steps, an example from a Grade 10 class, the common pitfalls, and — for a
 * strategy that is a form of one of the lesson-plan styles — a button that opens
 * the lesson-plan screen with that style picked (`lessonPlanRouteFor`). The
 * teacher picks the lesson there; no topic is carried.
 */
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { ToolHeader } from '@/components/ui/ToolHeader';
import { Button } from '@/components/ui/Button';
import { useSurface } from '@/components/ui/Surface';
import { ICON, ICON_DISPLAY, conceptOf, type IconName } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { readableOn, textOn } from '@/services/readableColor';
import { localizeDigits } from '@/services/whiteboardModel';
import { formatListDate } from '@/services/evaluationRow';
import {
  GROUP_SIZE_LABEL,
  categoryOf,
  lessonPlanRouteFor,
  ltrFormulas,
  strategyById,
  type Bilingual,
} from '@/services/teachingStrategies';

const ACCENT = conceptOf('teaching-strategies').color;

export default function TeachingStrategyScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, lang, isRTL } = useLanguage();
  const surface = useSurface();
  const { id } = useLocalSearchParams<{ id: string }>();
  const strategy = strategyById(id);

  const align = { textAlign: isRTL ? 'right' : 'left' } as const;
  const row = { flexDirection: isRTL ? 'row-reverse' : 'row' } as const;
  const accentText = readableOn(ACCENT, colors.card);

  if (!strategy) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <ToolHeader title={t('toolStrategiesTitle')} concept="teaching-strategies" sourceBadge={false} topPad={insets.top} isRTL={isRTL} />
        <View style={styles.missing}>
          <Ionicons name="alert-circle" size={ICON_DISPLAY[1]} color={colors.mutedForeground} />
          <Text style={[styles.missingText, { color: colors.foreground }]}>{t('strategiesNotFound')}</Text>
          <Button label={t('strategiesBackToList')} variant="secondary" onPress={() => router.replace('/teaching-strategies')} />
        </View>
      </View>
    );
  }

  /** The reader's language, with any Latin formula in Arabic prose held left-to-right. */
  const show = (b: Bilingual) => ltrFormulas(b[lang], lang);
  const cat = categoryOf(strategy.category);
  const plan = lessonPlanRouteFor(strategy);
  const meta = [
    localizeDigits(t('strategiesMinutes', strategy.minutes[0], strategy.minutes[1]), lang),
    GROUP_SIZE_LABEL[strategy.groupSize][lang],
  ];

  const section = (icon: IconName, title: string, body: React.ReactNode) => (
    <View style={[styles.section, surface]}>
      <View style={[styles.sectionHead, row]}>
        <Ionicons name={icon} size={ICON.lg} color={accentText} />
        <Text style={[styles.sectionTitle, align, { color: colors.foreground }]}>{title}</Text>
      </View>
      {body}
    </View>
  );
  const para = (text: string) => <Text style={[styles.para, align, { color: colors.foreground }]}>{text}</Text>;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ToolHeader
        title={show(strategy.title)}
        subtitle={show(strategy.summary)}
        eyebrow={{ icon: cat.icon, label: cat.title[lang] }}
        concept="teaching-strategies"
        sourceBadge={false}
        topPad={insets.top}
        isRTL={isRTL}
      />
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + SPACE.page }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.column}>
          <View style={[styles.metaRow, row]}>
            {meta.map(m => (
              <View key={m} style={[styles.metaPill, { borderColor: colors.border, backgroundColor: colors.card }]}>
                <Text style={[styles.metaText, { color: accentText }]}>{m}</Text>
              </View>
            ))}
          </View>

          {section('time-outline', t('strategiesWhenToUse'), para(show(strategy.whenToUse)))}

          {section(
            'list-outline',
            t('strategiesSteps'),
            <View style={styles.steps}>
              {strategy.steps.map((step, i) => (
                <View key={i} style={[styles.step, row]}>
                  <View style={[styles.stepNum, { backgroundColor: ACCENT }]}>
                    <Text style={[styles.stepNumText, { color: textOn(ACCENT) }]}>{localizeDigits(String(i + 1), lang)}</Text>
                  </View>
                  <Text style={[styles.para, styles.stepText, align, { color: colors.foreground }]}>{show(step)}</Text>
                </View>
              ))}
            </View>,
          )}

          {section('school-outline', t('strategiesExample'), para(show(strategy.example)))}

          {section(
            'alert-circle',
            t('strategiesPitfalls'),
            <View style={styles.steps}>
              {strategy.pitfalls.map((p, i) => (
                <View key={i} style={[styles.step, row]}>
                  <Ionicons name="close-circle" size={ICON.md} color={colors.mutedForeground} style={styles.bullet} />
                  <Text style={[styles.para, styles.stepText, align, { color: colors.foreground }]}>{show(p)}</Text>
                </View>
              ))}
            </View>,
          )}

          {section(
            'book-outline',
            t('strategiesSource'),
            <View style={styles.steps}>
              {/* A citation is Latin text inside Arabic copy: it keeps its own direction, as the advisor's does. */}
              <Text style={[styles.cite, { color: colors.foreground }]}>{strategy.source.cite}</Text>
              <Text style={[styles.reviewed, align, { color: colors.mutedForeground }]}>{t('strategiesSourceNote')}</Text>
            </View>,
          )}

          {strategy.reviewedOn ? (
            <Text style={[styles.reviewed, align, { color: colors.mutedForeground }]}>
              {/* A readable date, never a bare «٢٠٢٦-١٢-٠٣» (its digits and hyphens reorder in Arabic). Noon, so no zone moves the day. */}
              {t('strategiesReviewedOn', formatListDate(`${strategy.reviewedOn}T12:00:00`, lang) ?? strategy.reviewedOn)}
            </Text>
          ) : null}

          {plan ? (
            <View style={styles.planBox}>
              <Button
                label={t('strategiesPlanLesson')}
                fill={ACCENT}
                fullWidth
                onPress={() => router.push(plan)}
              />
              <Text style={[styles.planHint, { color: colors.mutedForeground }]}>{t('strategiesPlanLessonHint')}</Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { padding: SPACE.lg },
  column: { width: '100%', maxWidth: 760, alignSelf: 'center', gap: SPACE.lg },
  metaRow: { flexWrap: 'wrap', gap: SPACE.sm },
  metaPill: { borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: SPACE.md, paddingVertical: SPACE.xs },
  metaText: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption },
  section: { padding: SPACE.lg, borderRadius: RADIUS.lg, gap: SPACE.md },
  sectionHead: { alignItems: 'center', gap: SPACE.sm },
  sectionTitle: { flex: 1, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg },
  para: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, lineHeight: 26 },
  steps: { gap: SPACE.md },
  step: { alignItems: 'flex-start', gap: SPACE.md },
  stepNum: { width: 28, height: 28, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.label },
  stepText: { flex: 1 },
  bullet: { marginTop: SPACE.xs },
  reviewed: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption },
  cite: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 20, textAlign: 'left', writingDirection: 'ltr' },
  planBox: { gap: SPACE.sm },
  planHint: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, textAlign: 'center' },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACE.md, padding: SPACE.xl },
  missingText: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg, textAlign: 'center' },
});
