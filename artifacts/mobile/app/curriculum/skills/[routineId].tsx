/**
 * Present mode — one Skills Corner routine, for the projector. It opens on the
 * board: one example at a time, something for the class to do, a countdown, and
 * the answer hidden until asked for. The teacher's notes (purpose, why now,
 * steps, what to say, success levels) are behind «دليل المعلم».
 *
 * The id in the URL is shareable and untrusted: it resolves through
 * `resolveSkillParam`, or the screen says it could not find the routine.
 */
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { SKILLS_SUBJECT_IDS, examplesFor } from '@workspace/curriculum/skills';
import { SUBJECTS } from '@workspace/curriculum';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { getLessonById } from '@/services/knowledgeBase';
import { canFullscreen, isFullscreen, onFullscreenChange, toggleFullscreen } from '@/services/presentationUtils';
import { copyToClipboard } from '@/services/share';
import { examplePlace } from '@/services/skillsGrades';
import { resolveSkillParam, skillsShareUrl } from '@/services/skillsLinks';
import { GROUP_LABEL, LEVEL_LABEL, SKILL_LABEL, localDigits } from '@/services/skillsLabels';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { ExampleActivity } from '@/components/skills/Boards';
import { Pill, useBoardStyle } from '@/components/skills/BoardParts';
import { BoardTimer } from '@/components/skills/BoardTimer';
import { useSurface } from '@/components/ui/Surface';

export default function SkillRoutineScreen() {
  const { routineId } = useLocalSearchParams<{ routineId: string }>();
  const colors = useColors();
  const surface = useSurface();
  const { t, lang, isRTL } = useLanguage();
  const { wide, row } = useBoardStyle();
  const [copied, setCopied] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
  }, []);
  // The browser can leave full screen without us (Esc, F11), so read it back.
  useEffect(() => (canFullscreen ? onFullscreenChange(() => setFullscreen(isFullscreen())) : undefined), []);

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
  const examples = examplesFor(routine, subjectId);
  const count = examples.length;
  const at = Math.min(index, count - 1);
  const example = examples[at]!;
  const lesson = getLessonById(example.lessonId);
  const lessonTitle = lesson ? (ar ? lesson.titleAr : lesson.titleEn) : '';
  const counter = [localDigits(t('skillsExampleOf', at + 1, count), l), examplePlace(example, l), lessonTitle].filter(Boolean).join(' · ');
  const subtitle = [t(SKILL_LABEL[routine.skill]), localDigits(t('skillsMinutes', routine.minutes), l), t(GROUP_LABEL[routine.group])].join(' · ');
  const body = { fontSize: TYPE.body, color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: align } as const;
  const heading = [styles.heading, { color: colors.primary, textAlign: align, fontFamily: 'ReadexPro_600SemiBold' }];
  const subjectName = (id: string) => {
    const s = SUBJECTS.find(x => x.id === id);
    return s ? (ar ? s.nameAr : s.name) : id;
  };
  const showSubject = (id: string | null) => {
    setSubjectId(id);
    setIndex(0);
  };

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
        <Pill icon="book-outline" label={t('skillsGuide')} selected={guideOpen} expanded={guideOpen} onPress={() => setGuideOpen(o => !o)} />
        {/* A phone's browser has no full screen worth offering (iPhone Safari has none at all). */}
        {canFullscreen && wide ? (
          <Pill
            icon={fullscreen ? 'contract-outline' : 'expand-outline'}
            label={t(fullscreen ? 'skillsExitFullScreen' : 'skillsFullScreen')}
            onPress={toggleFullscreen}
          />
        ) : null}
        <Pill icon={copied ? 'checkmark' : 'link-outline'} label={t(copied ? 'labLinkCopied' : 'labCopyLink')} onPress={copyLink} />
      </View>

      {guideOpen ? (
        <View style={[styles.panel, surface]}>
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

      {/* The board */}
      <View style={[styles.panel, surface]}>
        <View style={[styles.boardHead, row]}>
          <View style={[styles.subjects, row]}>
            <Pill label={t('skillsAllExamples')} selected={subjectId === null} onPress={() => showSubject(null)} />
            {SKILLS_SUBJECT_IDS.map(id => (
              <Pill key={id} label={subjectName(id)} selected={subjectId === id} onPress={() => showSubject(id)} />
            ))}
          </View>
          <BoardTimer key={example.promptAr + example.lessonId} seconds={routine.timerSeconds} />
        </View>
        <Text style={[styles.counter, { color: colors.mutedForeground, textAlign: align, fontFamily: 'ReadexPro_500Medium' }]}>
          {counter}
        </Text>
        <ExampleActivity key={example.promptAr + example.lessonId} example={example} />

        <View style={[styles.nav, row]}>
          <Pill icon={isRTL ? 'chevron-forward' : 'chevron-back'} label={t('skillsPrev')} disabled={at === 0} onPress={() => setIndex(at - 1)} />
          <Pill icon={isRTL ? 'chevron-back' : 'chevron-forward'} label={t('skillsNext')} disabled={at === count - 1} onPress={() => setIndex(at + 1)} />
        </View>
      </View>
    </CornerFrame>
  );
}

const styles = StyleSheet.create({
  missing: { textAlign: 'center', padding: SPACE.section },
  actions: { flexWrap: 'wrap', gap: SPACE.sm, paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg },
  panel: { marginHorizontal: SPACE.lg, marginTop: SPACE.lg, padding: SPACE.lg, gap: SPACE.sm, borderRadius: RADIUS.lg },
  heading: { fontSize: TYPE.body, marginTop: SPACE.sm },
  listRow: { gap: SPACE.sm, alignItems: 'flex-start' },
  bullet: { minWidth: 24, textAlign: 'center', fontSize: TYPE.body },
  level: { minWidth: 72, fontSize: TYPE.label },
  boardHead: { flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md },
  subjects: { flexWrap: 'wrap', gap: SPACE.sm },
  counter: { fontSize: TYPE.caption },
  nav: { justifyContent: 'space-between', marginTop: SPACE.lg },
});
