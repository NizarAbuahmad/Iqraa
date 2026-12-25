/**
 * «ركن المهارات» — the Skills Corner shelf: thinking routines for the age of AI,
 * filterable by skill and subject. Spec:
 * docs/superpowers/specs/2026-12-04-skills-corner-design.md
 *
 * The library shows its tile to teachers; the route is open to every role by
 * the `/curriculum` prefix, and nothing in a routine is private.
 */
import { TYPE } from '@/constants/theme';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { SKILL_IDS, SKILLS_SUBJECT_IDS, filterSkillRoutines, type SkillId, type SkillRoutine } from '@workspace/curriculum/skills';
import { SUBJECTS } from '@workspace/curriculum';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { skillsRoutinePath } from '@/services/skillsLinks';
import { GROUP_LABEL, SKILL_ICON, SKILL_LABEL, localDigits } from '@/services/skillsLabels';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { CornerGrid } from '@/components/corners/CornerGrid';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';
import type { TranslationKey } from '@/services/i18n';

type Colors = ReturnType<typeof useColors>;
type TFn = (key: TranslationKey, ...args: any[]) => string;

function RoutineCard({ routine, colors, isRTL, lang, t }: { routine: SkillRoutine; colors: Colors; isRTL: boolean; lang: 'ar' | 'en'; t: TFn }) {
  const surface = useSurface();
  const ar = lang === 'ar';
  const align = isRTL ? 'right' : 'left';
  const meta = [t(SKILL_LABEL[routine.skill]), localDigits(t('skillsMinutes', routine.minutes), lang), t(GROUP_LABEL[routine.group])].join(' · ');
  return (
    <PressableScale
      onPress={() => {
        Haptics.selectionAsync();
        router.push(skillsRoutinePath(routine.id) as never);
      }}
      accessibilityRole="button"
      style={[styles.card, surface, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
    >
      <View style={[styles.icon, { backgroundColor: colors.secondary }]}>
        <Ionicons name={SKILL_ICON[routine.skill]} size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.title, { color: colors.foreground, textAlign: align, fontFamily: 'ReadexPro_600SemiBold' }]}>
          {ar ? routine.titleAr : routine.titleEn}
        </Text>
        <Text style={[styles.meta, { color: colors.primary, textAlign: align, fontFamily: 'ReadexPro_500Medium' }]}>{meta}</Text>
        <Text numberOfLines={2} style={[styles.purpose, { color: colors.mutedForeground, textAlign: align, fontFamily: 'Almarai_400Regular' }]}>
          {ar ? routine.purposeAr : routine.purposeEn}
        </Text>
      </View>
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.mutedForeground} />
    </PressableScale>
  );
}

function Chip({ label, on, onPress, colors }: { label: string; on: boolean; onPress: () => void; colors: Colors }) {
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="button"
      aria-selected={on}
      style={[styles.chip, { backgroundColor: on ? colors.primary : colors.muted }]}
    >
      <Text style={{ color: on ? colors.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

/** A caption over a chip row, so the two «كل» chips are not mistaken for one filter. */
function FilterLabel({ text, colors, align }: { text: string; colors: Colors; align: 'left' | 'right' }) {
  return (
    <Text style={[styles.filterLabel, { color: colors.mutedForeground, textAlign: align, fontFamily: 'ReadexPro_500Medium' }]}>{text}</Text>
  );
}

export default function SkillsShelfScreen() {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const [skill, setSkill] = useState<SkillId | null>(null);
  const [subjectId, setSubjectId] = useState<string | null>(null);

  const shown = filterSkillRoutines({ skill: skill ?? undefined, subjectId: subjectId ?? undefined });
  const subjectName = (id: string) => {
    const s = SUBJECTS.find(x => x.id === id);
    return s ? (lang === 'ar' ? s.nameAr : s.name) : id;
  };
  const row = { flexDirection: isRTL ? 'row-reverse' : 'row' } as const;
  const align = isRTL ? 'right' : 'left';

  return (
    <CornerFrame title={t('skillsTitle')} subtitle={t('skillsIntro')}>
      <FilterLabel text={t('skillsFilterSkill')} colors={colors} align={align} />
      <View style={[styles.chips, styles.chipsAfterLabel, row]}>
        <Chip colors={colors} label={t('skillsAllSkills')} on={skill === null} onPress={() => setSkill(null)} />
        {SKILL_IDS.map(id => (
          <Chip colors={colors} key={id} label={t(SKILL_LABEL[id])} on={skill === id} onPress={() => setSkill(id)} />
        ))}
      </View>
      <FilterLabel text={t('skillsFilterSubject')} colors={colors} align={align} />
      <View style={[styles.chips, styles.chipsAfterLabel, row]}>
        <Chip colors={colors} label={t('skillsAllSubjects')} on={subjectId === null} onPress={() => setSubjectId(null)} />
        {SKILLS_SUBJECT_IDS.map(id => (
          <Chip colors={colors} key={id} label={subjectName(id)} on={subjectId === id} onPress={() => setSubjectId(id)} />
        ))}
      </View>

      {shown.length === 0 ? (
        <Text style={[styles.empty, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{t('skillsEmpty')}</Text>
      ) : (
        <CornerGrid>
          {shown.map(r => (
            <RoutineCard key={r.id} routine={r} colors={colors} isRTL={isRTL} lang={lang as 'ar' | 'en'} t={t} />
          ))}
        </CornerGrid>
      )}
    </CornerFrame>
  );
}

const styles = StyleSheet.create({
  chips: { flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  filterLabel: { fontSize: 12, paddingHorizontal: 20, paddingTop: 16 },
  chipsAfterLabel: { paddingTop: 6 },
  chip: { paddingHorizontal: 16, minHeight: 44, justifyContent: 'center', borderRadius: 999 },
  card: { flexGrow: 1, alignItems: 'center', gap: 12, padding: 16 },
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: TYPE.body },
  meta: { fontSize: 13, marginTop: 2 },
  purpose: { fontSize: 13, marginTop: 4 },
  empty: { textAlign: 'center', padding: 32 },
});
