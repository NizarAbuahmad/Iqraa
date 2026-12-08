/**
 * The practice solution of a «اكتشف خطأ الذكاء الاصطناعي» example: numbered
 * steps, labelled honestly as Iqrra's practice text. Once the answer is shown,
 * the wrong step is marked and the fix sits under it. Never shows «تم التحقق».
 */
import { TYPE } from '@/constants/theme';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AiSolution } from '@workspace/curriculum/skills';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { MathParagraph } from '@/components/ui/MathParagraph';
import { localDigits } from '@/services/skillsLabels';

export function AiSolutionCard({ solution, revealed }: { solution: AiSolution; revealed: boolean }) {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const ar = lang === 'ar';
  const steps = ar ? solution.stepsAr : solution.stepsEn;
  const row = { flexDirection: isRTL ? 'row-reverse' : 'row' } as const;
  const align = isRTL ? ('right' as const) : ('left' as const);
  const body = { fontSize: TYPE.bodyLg, color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: align } as const;

  return (
    <View style={[styles.box, { borderColor: colors.border, backgroundColor: colors.muted }]}>
      <View style={[styles.label, row]}>
        <Ionicons name="information-circle" size={16} color={colors.mutedForeground} />
        <Text style={{ flex: 1, color: colors.mutedForeground, fontSize: 13, fontFamily: 'ReadexPro_500Medium', textAlign: align }}>
          {t('skillsAiLabel')}
        </Text>
      </View>
      {steps.map((step, i) => {
        const wrong = revealed && i === solution.wrongStep;
        return (
          <View key={i}>
            <View style={[styles.step, row, wrong && { borderColor: colors.destructive, borderWidth: 2 }]}>
              <Text style={[styles.num, { color: colors.primary, fontFamily: 'ReadexPro_700Bold' }]}>{localDigits(String(i + 1), lang as 'ar' | 'en')}</Text>
              <MathParagraph text={step} style={body} isRTL={isRTL} containerStyle={{ flex: 1 }} />
            </View>
            {wrong ? (
              <View style={[styles.note, row]}>
                <Ionicons name="alert-circle" size={16} color={colors.destructive} />
                <Text style={{ color: colors.destructive, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>{t('skillsWrongStep')}</Text>
              </View>
            ) : null}
            {wrong ? (
              <View style={[styles.fix, row]}>
                <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                <Text style={{ color: colors.success, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>{t('skillsFix')}</Text>
                <MathParagraph text={ar ? solution.fixAr : solution.fixEn} style={body} isRTL={isRTL} containerStyle={{ flex: 1 }} />
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 8 },
  label: { alignItems: 'center', gap: 8 },
  step: { alignItems: 'flex-start', gap: 8, padding: 8, borderRadius: 8, borderWidth: 2, borderColor: 'transparent' },
  num: { fontSize: TYPE.body, minWidth: 24, textAlign: 'center' },
  note: { alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  fix: { alignItems: 'flex-start', gap: 8, paddingHorizontal: 8, paddingTop: 4 },
});
