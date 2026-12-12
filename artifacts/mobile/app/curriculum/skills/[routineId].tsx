/**
 * Present mode — one Skills Corner routine, for the projector. A prep panel for
 * the teacher (purpose, why now, steps, what to say, success levels) and a board
 * that shows one example at a time, with the answer hidden until asked for.
 *
 * The id in the URL is shareable and untrusted: it resolves through
 * `resolveSkillParam`, or the screen says it could not find the routine.
 */
import { TYPE } from '@/constants/theme';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { getLessonById } from '@/services/knowledgeBase';
import { copyToClipboard } from '@/services/share';
import { resolveSkillParam, skillsShareUrl } from '@/services/skillsLinks';
import { GROUP_LABEL, LEVEL_LABEL, SKILL_LABEL, localDigits } from '@/services/skillsLabels';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { MathParagraph } from '@/components/ui/MathParagraph';
import { useSurface } from '@/components/ui/Surface';
import { AiSolutionCard } from '@/components/skills/AiSolutionCard';

export default function SkillRoutineScreen() {
  const { routineId } = useLocalSearchParams<{ routineId: string }>();
  const colors = useColors();
  const surface = useSurface();
  const { t, lang, isRTL } = useLanguage();
  const [copied, setCopied] = useState(false);
  const [prepOpen, setPrepOpen] = useState(true);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
  }, []);

  const routine = resolveSkillParam(routineId);
  if (!routine) {
    return (
      <CornerFrame title={t('skillsTitle')}>
        <Text style={[styles.missing, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular' }]}>{t('skillsNotFound')}</Text>
      </CornerFrame>
    );
  }

  const l = lang as 'ar' | 'en';
  const ar = l === 'ar';
  const align = isRTL ? ('right' as const) : ('left' as const);
  const row = { flexDirection: isRTL ? 'row-reverse' : 'row' } as const;
  const count = routine.examples.length;
  const at = Math.min(index, count - 1);
  const example = routine.examples[at]!;
  const lesson = getLessonById(example.lessonId);
  const lessonTitle = lesson ? (ar ? lesson.titleAr : lesson.titleEn) : '';
  const go = (next: number) => {
    setIndex(next);
    setRevealed(false);
  };
  const subtitle = [t(SKILL_LABEL[routine.skill]), localDigits(t('skillsMinutes', routine.minutes), l), t(GROUP_LABEL[routine.group])].join(' · ');
  const body = { fontSize: TYPE.body, color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: align } as const;
  const heading = [styles.heading, { color: colors.primary, textAlign: align, fontFamily: 'ReadexPro_600SemiBold' }];

  const copyLink = async () => {
    try {
      await copyToClipboard(skillsShareUrl(routine.id));
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be refused (insecure origin, permissions): the button simply does not confirm.
    }
  };

  const list = (items: string[], numbered: boolean) =>
    items.map((s, i) => (
      <View key={i} style={[styles.listRow, row]}>
        <Text style={[styles.bullet, { color: colors.primary, fontFamily: 'ReadexPro_600SemiBold' }]}>
          {numbered ? localDigits(String(i + 1), l) : '•'}
        </Text>
        <Text style={[body, { flex: 1 }]}>{s}</Text>
      </View>
    ));

  return (
    <CornerFrame title={ar ? routine.titleAr : routine.titleEn} subtitle={subtitle}>
      <View style={[styles.actions, row]}>
        <Pressable onPress={copyLink} accessibilityRole="button" style={[styles.pill, row, { backgroundColor: colors.muted }]}>
          <Ionicons name={copied ? 'checkmark' : 'link-outline'} size={16} color={colors.foreground} />
          <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>
            {copied ? t('labLinkCopied') : t('labCopyLink')}
          </Text>
        </Pressable>
      </View>

      {/* Teacher prep */}
      <View style={[styles.panel, surface]}>
        <Pressable
          onPress={() => setPrepOpen(o => !o)}
          accessibilityRole="button"
          aria-expanded={prepOpen}
          style={[styles.panelHead, row]}
        >
          <Text style={[heading, { flex: 1 }]}>{t('skillsPrepTitle')}</Text>
          <Ionicons name={prepOpen ? 'chevron-up' : 'chevron-down'} size={20} color={colors.mutedForeground} />
        </Pressable>
        {prepOpen ? (
          <View style={{ gap: 8 }}>
            <Text style={heading}>{t('skillsPurpose')}</Text>
            <Text style={body}>{ar ? routine.purposeAr : routine.purposeEn}</Text>
            <Text style={heading}>{t('skillsWhyNow')}</Text>
            <Text style={body}>{ar ? routine.whyNowAr : routine.whyNowEn}</Text>
            <Text style={heading}>{t('skillsSteps')}</Text>
            {list(ar ? routine.stepsAr : routine.stepsEn, true)}
            <Text style={heading}>{t('skillsSay')}</Text>
            {list(ar ? routine.sayAr : routine.sayEn, false)}
            <Text style={heading}>{t('skillsLevels')}</Text>
            {(ar ? routine.levelsAr : routine.levelsEn).map((s, i) => (
              <View key={i} style={[styles.listRow, row]}>
                <Text style={[styles.level, { color: colors.primary, fontFamily: 'ReadexPro_600SemiBold' }]}>{t(LEVEL_LABEL[i]!)}</Text>
                <Text style={[body, { flex: 1 }]}>{s}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      {/* The board */}
      <View style={[styles.panel, surface]}>
        <Text style={[styles.counter, { color: colors.mutedForeground, textAlign: align, fontFamily: 'ReadexPro_500Medium' }]}>
          {localDigits(t('skillsExampleOf', at + 1, count), l)}
          {lessonTitle ? ` · ${lessonTitle}` : ''}
        </Text>
        <MathParagraph
          text={ar ? example.promptAr : example.promptEn}
          style={{ fontSize: 24, color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }}
          isRTL={isRTL}
        />
        {example.aiSolution ? <AiSolutionCard solution={example.aiSolution} revealed={revealed} /> : null}

        <Pressable
          onPress={() => setRevealed(r => !r)}
          accessibilityRole="button"
          aria-expanded={revealed}
          style={[styles.reveal, { backgroundColor: colors.primary }]}
        >
          <Text style={{ color: colors.primaryForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
            {revealed ? t('skillsHideAnswer') : t('skillsShowAnswer')}
          </Text>
        </Pressable>
        {revealed ? (
          <View style={[styles.answer, { backgroundColor: colors.secondary }]}>
            <MathParagraph text={ar ? example.answerAr : example.answerEn} style={{ ...body, fontSize: TYPE.bodyLg }} isRTL={isRTL} />
          </View>
        ) : null}

        <View style={[styles.nav, row]}>
          <Pressable
            onPress={() => go(at - 1)}
            disabled={at === 0}
            accessibilityRole="button"
            style={[styles.pill, row, { backgroundColor: colors.muted, opacity: at === 0 ? 0.4 : 1 }]}
          >
            <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={16} color={colors.foreground} />
            <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium' }}>{t('skillsPrev')}</Text>
          </Pressable>
          <Pressable
            onPress={() => go(at + 1)}
            disabled={at === count - 1}
            accessibilityRole="button"
            style={[styles.pill, row, { backgroundColor: colors.muted, opacity: at === count - 1 ? 0.4 : 1 }]}
          >
            <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_500Medium' }}>{t('skillsNext')}</Text>
            <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.foreground} />
          </Pressable>
        </View>
      </View>
    </CornerFrame>
  );
}

const styles = StyleSheet.create({
  missing: { textAlign: 'center', padding: 32 },
  actions: { paddingHorizontal: 16, paddingTop: 16 },
  pill: { alignItems: 'center', gap: 8, paddingHorizontal: 16, minHeight: 44, borderRadius: 999 },
  panel: { marginHorizontal: 16, marginTop: 16, padding: 16, gap: 8, borderRadius: 16 },
  panelHead: { alignItems: 'center', minHeight: 44 },
  heading: { fontSize: TYPE.body, marginTop: 8 },
  listRow: { gap: 8, alignItems: 'flex-start' },
  bullet: { minWidth: 24, textAlign: 'center', fontSize: TYPE.body },
  level: { minWidth: 72, fontSize: 13 },
  counter: { fontSize: 13 },
  reveal: { alignSelf: 'center', paddingHorizontal: 24, minHeight: 44, justifyContent: 'center', borderRadius: 999 },
  answer: { padding: 16, borderRadius: 16 },
  nav: { justifyContent: 'space-between', marginTop: 8 },
});
