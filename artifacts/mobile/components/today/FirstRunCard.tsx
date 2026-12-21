/**
 * «الطريق إلى أول نتيجة» on Create (docs/superpowers/specs/2026-12-10-first-run-checklist-design.md):
 * four short steps that end in the class-result card, one main button that does
 * the first step not done, and a preview of what the result will look like.
 *
 * The steps are derived (`services/firstRun.ts`), never stored. The preview is a
 * local `useState`: it draws the real `ClassResultView` with made-up numbers,
 * says so in two places, creates nothing and calls no server.
 *
 * Colour is never the only signal: a done step is a filled check and a struck
 * label, an open one is its number, and each row says «تمت» / «لم تتم بعد» to a
 * screen reader.
 */
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { Surface } from '@/components/ui/Surface';
import { Entrance } from '@/components/ui/Entrance';
import { PressableScale } from '@/components/ui/PressableScale';
import { ClassResultView } from '@/components/today/ClassResultView';
import { ICON } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { demoClassSummary, type FirstRunProgress, type FirstRunStepId } from '@/services/firstRun';
import type { TranslationKey } from '@/services/i18n';

const COPY: Record<FirstRunStepId, { title: TranslationKey; hint: TranslationKey; cta: TranslationKey }> = {
  assignments: { title: 'firstRunAssignmentsTitle', hint: 'firstRunAssignmentsHint', cta: 'firstRunAssignmentsCta' },
  material: { title: 'firstRunMaterialTitle', hint: 'firstRunMaterialHint', cta: 'firstRunMaterialCta' },
  class: { title: 'firstRunClassTitle', hint: 'firstRunClassHint', cta: 'firstRunClassCta' },
  quiz: { title: 'firstRunQuizTitle', hint: 'firstRunQuizHint', cta: 'firstRunQuizCta' },
};

export function FirstRunCard({
  progress, onAct, onClose, entranceIndex,
}: {
  progress: FirstRunProgress;
  /** The main button: do this step. */
  onAct: (id: FirstRunStepId) => void;
  onClose: () => void;
  entranceIndex?: number;
}) {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const [demo, setDemo] = useState(false);
  const [demoNote, setDemoNote] = useState(false);
  const demoSummary = useMemo(() => demoClassSummary(), []);

  const align = isRTL ? 'right' : 'left';
  const row = isRTL ? 'row-reverse' : 'row';
  const total = progress.steps.length;

  const toggleDemo = () => {
    setDemo(on => !on);
    setDemoNote(false);
  };

  const card = (
    <Surface style={styles.card}>
      <View style={[styles.head, { flexDirection: row }]}>
        <View style={styles.headText}>
          <Text style={[styles.title, { color: colors.foreground, textAlign: align }]}>{t('firstRunTitle')}</Text>
          <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>
            {t('firstRunProgress', progress.doneCount, total)}
          </Text>
        </View>
        <Pressable
          onPress={onClose}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('firstRunClose')}
          style={styles.close}
        >
          <Ionicons name="close" size={ICON.md} color={colors.mutedForeground} />
        </Pressable>
      </View>

      <View style={[styles.bar, { flexDirection: row }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {progress.steps.map(s => (
          <View key={s.id} style={[styles.seg, { backgroundColor: s.done ? colors.primary : colors.muted }]} />
        ))}
      </View>

      <Text style={[styles.headline, { color: colors.foreground, textAlign: align }]}>
        {progress.allDone ? t('firstRunHeadlineReady') : t('firstRunHeadline')}
      </Text>

      <View
        accessible
        accessibilityLabel={t('firstRunProgress', progress.doneCount, total)}
        style={styles.steps}
      >
        {progress.steps.map((s, i) => {
          const copy = COPY[s.id];
          return (
            <View
              key={s.id}
              accessible
              accessibilityLabel={`${t(copy.title)}. ${s.done ? t('firstRunStepDone') : t('firstRunStepOpen')}`}
              style={[styles.step, { flexDirection: row }]}
            >
              {s.done ? (
                <Ionicons name="checkmark-circle" size={ICON.lg} color={colors.primary} />
              ) : (
                <View style={[styles.num, { borderColor: colors.controlBorder }]}>
                  <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption }}>{i + 1}</Text>
                </View>
              )}
              <View style={styles.stepText}>
                <Text
                  style={[
                    styles.stepTitle,
                    { color: s.done ? colors.mutedForeground : colors.foreground, textAlign: align },
                    s.done ? { textDecorationLine: 'line-through' } : null,
                  ]}
                >
                  {t(copy.title)}
                </Text>
                {!s.done ? (
                  <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t(copy.hint)}</Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>

      {progress.next ? (
        <PressableScale
          onPress={() => onAct(progress.next!)}
          accessibilityRole="button"
          style={[styles.button, { backgroundColor: colors.primary, alignSelf: isRTL ? 'flex-end' : 'flex-start' }]}
        >
          <Text style={{ color: colors.primaryForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
            {t(COPY[progress.next].cta)}
          </Text>
        </PressableScale>
      ) : null}

      <View style={[styles.divider, { backgroundColor: colors.border }]} />

      <Text style={[styles.sectionTitle, { color: colors.foreground, textAlign: align }]}>{t('classResultTitle')}</Text>
      <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('firstRunResultHint')}</Text>

      <Pressable
        onPress={toggleDemo}
        accessibilityRole="button"
        aria-pressed={demo}
        style={[styles.demoBtn, { borderColor: colors.controlBorder, alignSelf: isRTL ? 'flex-end' : 'flex-start' }]}
      >
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption }}>
          {demo ? t('firstRunDemoOff') : t('firstRunDemoOn')}
        </Text>
      </Pressable>

      {demo ? (
        <View style={styles.demo}>
          <View style={[styles.chip, { backgroundColor: colors.muted, alignSelf: isRTL ? 'flex-end' : 'flex-start' }]}>
            <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption }}>
              {t('firstRunDemoChip')}
            </Text>
          </View>
          <ClassResultView summary={demoSummary} onWorksheet={() => setDemoNote(true)} />
          {demoNote ? (
            <Text style={[styles.note, { color: colors.foreground, textAlign: align }]}>{t('firstRunDemoWorksheet')}</Text>
          ) : null}
          <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('firstRunDemoNote')}</Text>
        </View>
      ) : null}
    </Surface>
  );
  return entranceIndex === undefined ? card : <Entrance index={entranceIndex}>{card}</Entrance>;
}

const styles = StyleSheet.create({
  card: { padding: SPACE.lg, gap: SPACE.md },
  head: { alignItems: 'flex-start', justifyContent: 'space-between', gap: SPACE.sm },
  headText: { flex: 1, gap: 2 },
  title: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  bar: { gap: 4 },
  seg: { flex: 1, height: 6, borderRadius: RADIUS.pill },
  headline: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.body, lineHeight: 24 },
  steps: { gap: SPACE.md },
  step: { alignItems: 'flex-start', gap: SPACE.md },
  num: { width: 24, height: 24, borderRadius: RADIUS.pill, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  stepText: { flex: 1, gap: 2 },
  stepTitle: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.body, lineHeight: 24 },
  note: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 20 },
  button: { minHeight: 44, borderRadius: RADIUS.md, paddingHorizontal: SPACE.lg, justifyContent: 'center' },
  divider: { height: 1, marginVertical: SPACE.xs },
  sectionTitle: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body },
  demoBtn: { minHeight: 44, borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.lg, justifyContent: 'center' },
  demo: { gap: SPACE.md },
  chip: { borderRadius: RADIUS.pill, paddingHorizontal: SPACE.md, minHeight: 32, justifyContent: 'center' },
});
