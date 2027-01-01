/**
 * «ركن المهارات» — the Skills Corner shelf: short activities a teacher runs on
 * the board. The lead one can be tried right here; the rest sit under two
 * headings. Specs: docs/superpowers/specs/2026-12-04-skills-corner-design.md and
 * 2026-12-25-skills-corner-boards-design.md.
 *
 * The library shows its tile to teachers; the route is open to every role by
 * the `/curriculum` prefix, and nothing in a routine is private.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  FIND_AI_MISTAKE_ID, SKILL_FAMILIES, familyRoutines, getSkillRoutine, routineAction, type SkillRoutine,
} from '@workspace/curriculum/skills';
import { ICON } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { coverageLine } from '@/services/skillsGrades';
import { skillsRoutinePath } from '@/services/skillsLinks';
import { ACTION_LABEL, FAMILY_LABEL, GROUP_LABEL, SKILL_ICON, localDigits } from '@/services/skillsLabels';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { CornerGrid } from '@/components/corners/CornerGrid';
import { ExampleActivity } from '@/components/skills/Boards';
import { Pill } from '@/components/skills/BoardParts';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';

const open = (id: string) => {
  Haptics.selectionAsync();
  router.push(skillsRoutinePath(id) as never);
};

function RoutineCard({ routine }: { routine: SkillRoutine }) {
  const colors = useColors();
  const surface = useSurface();
  const { t, lang, isRTL } = useLanguage();
  const ar = lang === 'ar';
  const align = isRTL ? 'right' : 'left';
  const meta = [
    t(ACTION_LABEL[routineAction(routine)]),
    localDigits(t('skillsMinutes', routine.minutes), lang as 'ar' | 'en'),
    t(GROUP_LABEL[routine.group]),
  ].join(' · ');
  return (
    <PressableScale onPress={() => open(routine.id)} style={[styles.card, surface, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      <View style={[styles.icon, { backgroundColor: colors.secondary }]}>
        <Ionicons name={SKILL_ICON[routine.skill]} size={ICON.lg} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.title, { color: colors.foreground, textAlign: align, fontFamily: 'ReadexPro_600SemiBold' }]}>
          {ar ? routine.titleAr : routine.titleEn}
        </Text>
        <Text style={[styles.meta, { color: colors.primary, textAlign: align, fontFamily: 'ReadexPro_500Medium' }]}>{meta}</Text>
        <Text style={[styles.meta, { color: colors.foreground, textAlign: align, fontFamily: 'ReadexPro_600SemiBold' }]}>
          {coverageLine(routine.examples, lang as 'ar' | 'en')}
        </Text>
        <Text style={[styles.purpose, { color: colors.mutedForeground, textAlign: align, fontFamily: 'Almarai_400Regular' }]}>
          {ar ? routine.purposeAr : routine.purposeEn}
        </Text>
      </View>
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.lg} color={colors.mutedForeground} />
    </PressableScale>
  );
}

export default function SkillsShelfScreen() {
  const colors = useColors();
  const surface = useSurface();
  const { t, lang, isRTL } = useLanguage();
  const align = isRTL ? ('right' as const) : ('left' as const);
  const lead = getSkillRoutine(FIND_AI_MISTAKE_ID);

  return (
    <CornerFrame title={t('skillsTitle')} subtitle={t('skillsIntro')}>
      {lead ? (
        <View style={[styles.lead, surface]}>
          <Text style={[styles.meta, { color: colors.primary, textAlign: align, fontFamily: 'ReadexPro_600SemiBold' }]}>{t('skillsStartHere')}</Text>
          <Text accessibilityRole="header" style={[styles.leadTitle, { color: colors.foreground, textAlign: align, fontFamily: 'ReadexPro_700Bold' }]}>
            {lang === 'ar' ? lead.titleAr : lead.titleEn}
          </Text>
          <Text style={[styles.meta, { color: colors.foreground, textAlign: align, fontFamily: 'ReadexPro_600SemiBold' }]}>
            {coverageLine(lead.examples, lang as 'ar' | 'en')}
          </Text>
          <ExampleActivity example={lead.examples[0]!} />
          <View style={{ alignItems: 'center' }}>
            <Pill label={t('skillsOpenFull')} icon="open-outline" onPress={() => open(lead.id)} />
          </View>
        </View>
      ) : null}

      {SKILL_FAMILIES.map(f => (
        <View key={f.id} style={styles.family}>
          <Text accessibilityRole="header" style={[styles.familyTitle, { color: colors.foreground, textAlign: align, fontFamily: 'ReadexPro_700Bold' }]}>
            {t(FAMILY_LABEL[f.id].title)}
          </Text>
          <Text style={[styles.familyHint, { color: colors.mutedForeground, textAlign: align, fontFamily: 'Almarai_400Regular' }]}>
            {t(FAMILY_LABEL[f.id].hint)}
          </Text>
          <CornerGrid>
            {familyRoutines(f.id).filter(r => r.id !== lead?.id).map(r => <RoutineCard key={r.id} routine={r} />)}
          </CornerGrid>
        </View>
      ))}
    </CornerFrame>
  );
}

const styles = StyleSheet.create({
  lead: { margin: SPACE.lg, marginBottom: 0, padding: SPACE.lg, gap: SPACE.sm },
  leadTitle: { fontSize: TYPE.headline },
  family: { paddingTop: SPACE.xxl },
  familyTitle: { fontSize: TYPE.title, paddingHorizontal: SPACE.lg },
  familyHint: { fontSize: TYPE.body, paddingHorizontal: SPACE.lg, marginTop: SPACE.xs },
  card: { flexGrow: 1, alignItems: 'center', gap: SPACE.md, padding: SPACE.lg },
  icon: { width: 44, height: 44, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: TYPE.body },
  meta: { fontSize: TYPE.caption, marginTop: SPACE.xxs },
  purpose: { fontSize: TYPE.caption, marginTop: SPACE.xs },
});
