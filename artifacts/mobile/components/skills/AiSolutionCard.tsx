/**
 * «اكتشف خطأ الذكاء الاصطناعي»: numbered steps, labelled honestly as Iqrra's
 * practice text. The class taps the step it thinks is wrong. A right step says so,
 * a step past the mistake sends them back, and the mistake itself reveals the
 * answer, with the fix under it. Never shows «تم التحقق».
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AiSolution } from '@workspace/curriculum/skills';
import { ICON } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { MathParagraph } from '@/components/ui/MathParagraph';
import { useBoardStyle } from '@/components/skills/BoardParts';
import { stepVerdict } from '@/services/skillsBoard';
import { localDigits } from '@/services/skillsLabels';

export function AiSolutionCard({ solution, revealed, onFound }: { solution: AiSolution; revealed: boolean; onFound: () => void }) {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const { row, body, hint } = useBoardStyle();
  const [tapped, setTapped] = useState<number | null>(null);
  const ar = lang === 'ar';
  const steps = ar ? solution.stepsAr : solution.stepsEn;
  const verdict = tapped === null ? null : stepVerdict(tapped, solution.wrongStep);

  const tap = (i: number) => {
    setTapped(i);
    if (stepVerdict(i, solution.wrongStep) === 'found') onFound();
  };

  const note = (icon: 'alert-circle' | 'checkmark-circle' | 'information-circle', color: string, text: string) => (
    <View style={[styles.note, row]}>
      <Ionicons name={icon} size={ICON.md} color={color} />
      <Text style={{ flexShrink: 1, color, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>{text}</Text>
    </View>
  );

  return (
    <View style={{ gap: SPACE.sm }}>
      <Text style={hint}>{t('skillsFindPrompt')}</Text>
      <View style={[styles.box, { borderColor: colors.border, backgroundColor: colors.muted }]}>
        <View style={[styles.label, row]}>
          <Ionicons name="information-circle" size={ICON.md} color={colors.mutedForeground} />
          <Text style={[hint, { flex: 1, fontSize: TYPE.caption }]}>{t('skillsAiLabel')}</Text>
        </View>
        {steps.map((step, i) => {
          const wrong = revealed && i === solution.wrongStep;
          const tried = !revealed && i === tapped;
          return (
            <View key={i} style={{ gap: SPACE.xs }}>
              <Pressable
                onPress={() => tap(i)}
                disabled={revealed}
                accessibilityRole="button"
                aria-disabled={revealed}
                style={[styles.step, row, { backgroundColor: colors.card, borderColor: wrong ? colors.destructive : tried ? colors.primary : colors.border }]}
              >
                <Text style={[styles.num, { color: colors.primary, fontFamily: 'ReadexPro_700Bold' }]}>{localDigits(String(i + 1), lang as 'ar' | 'en')}</Text>
                <MathParagraph text={step} style={body} isRTL={isRTL} containerStyle={{ flex: 1 }} />
              </Pressable>
              {tried && verdict === 'sound' ? note('checkmark-circle', colors.success, t('skillsStepSound')) : null}
              {tried && verdict === 'after' ? note('information-circle', colors.primary, t('skillsStepAfter')) : null}
              {wrong ? note('alert-circle', colors.destructive, verdict === 'found' ? `${t('skillsFound')} ${t('skillsWrongStep')}` : t('skillsWrongStep')) : null}
              {wrong ? (
                <View style={[styles.note, row, { alignItems: 'flex-start' }]}>
                  {note('checkmark-circle', colors.success, t('skillsFix'))}
                  <MathParagraph text={ar ? solution.fixAr : solution.fixEn} style={body} isRTL={isRTL} containerStyle={{ flex: 1 }} />
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.lg, gap: SPACE.sm },
  label: { alignItems: 'center', gap: SPACE.sm },
  step: { alignItems: 'center', gap: SPACE.sm, padding: SPACE.md, minHeight: 48, borderRadius: RADIUS.md, borderWidth: 2 },
  num: { fontSize: TYPE.body, minWidth: 24, textAlign: 'center' },
  note: { alignItems: 'center', gap: SPACE.sm, paddingHorizontal: SPACE.xs },
});
