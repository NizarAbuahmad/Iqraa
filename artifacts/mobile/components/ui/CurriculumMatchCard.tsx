/**
 * «مطابقة المنهج» — facts about what a generated quiz or worksheet was made from
 * (docs/superpowers/specs/2027-01-01-curriculum-match-design.md).
 *
 * Deliberately a FACTS card: the lesson, how many questions came from the book or bank, whether this is the offline
 * sample, and how many of the lesson's key terms appear. It shows no score and never says a thing is verified; its
 * footer says the meaning was not checked. The numbers come from `buildCurriculumMatch` (pure, tested).
 *
 * Collapsed to its first two lines, expands on tap. Only the offline and no-lesson lines use the warning colour.
 */
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';
import { useLastGeneration } from '@/components/ui/AiSourceBadge';
import { DEMO_MODE } from '@/services/ai/demoMode';
import { type AiGenerationKind, resultFallbackNotice } from '@/services/ai/aiProvenance';
import { type CurriculumMatch, matchLineKeys } from '@/services/curriculumMatch';
import { readableOn } from '@/services/readableColor';
import { useLanguage } from '@/context/LanguageContext';
import { useColors } from '@/hooks/useColors';
import { SPACE, TYPE } from '@/constants/theme';

type Props = {
  match: CurriculumMatch;
  /** The lesson's title in the result's language, or a wide scope's label; null when nothing was picked. */
  lessonLabel: string | null;
  /** The generation kinds this screen makes (same meaning as in `AiFallbackNotice`). */
  kinds: readonly AiGenerationKind[];
};

type Line = { key: string; text: string; warn?: boolean };

export function CurriculumMatchCard({ match, lessonLabel, kinds }: Props) {
  const { t, isRTL } = useLanguage();
  const colors = useColors();
  const surface = useSurface();
  const last = useLastGeneration();
  const [open, setOpen] = useState(false);

  const sample = DEMO_MODE || resultFallbackNotice(DEMO_MODE, last, kinds) !== null;
  const align = isRTL ? 'right' : 'left';

  // Order and which lines apply are decided by the tested pure helper: scope, offline sample, terms.
  const lines: Line[] = matchLineKeys(match, { label: lessonLabel, sample }).map((k): Line => {
    switch (k) {
      case 'lesson': return { key: k, text: t('cmLesson', lessonLabel ?? '') };
      case 'wide': return { key: k, text: t('cmWide', match.lessonCount) };
      case 'scope': return { key: k, text: t('cmScope', lessonLabel ?? '') };
      case 'none': return { key: k, text: t('cmNoLesson'), warn: true };
      case 'sample': return { key: k, text: t('cmSample'), warn: true };
      case 'terms': return { key: k, text: t('cmTerms', match.touched.length, match.termsTotal ?? 0) };
    }
  });

  const shown = open ? lines : lines.slice(0, 2);
  const hasMore = lines.length > 2 || match.termsTotal !== null;
  const warnText = readableOn(colors.warning, colors.card);
  const linkColor = readableOn(colors.primary, colors.card);

  return (
    <View style={[styles.wrap, surface]}>
      <Text style={[styles.title, { fontFamily: 'ReadexPro_600SemiBold', color: colors.foreground, textAlign: align }]}>{t('cmTitle')}</Text>
      {shown.map(l => (
        <Text
          key={l.key}
          style={[styles.line, { fontFamily: 'Almarai_400Regular', color: l.warn ? warnText : colors.foreground, textAlign: align }]}
        >
          {l.text}
        </Text>
      ))}
      {open && match.termsTotal !== null && (
        <View style={{ gap: SPACE.xxs }}>
          {match.touched.length > 0 && (
            <Text style={[styles.detail, { fontFamily: 'Almarai_400Regular', color: colors.mutedForeground, textAlign: align }]}>
              {t('cmTermsUsed')}: {match.touched.join('، ')}
            </Text>
          )}
          {match.untouched.length > 0 && (
            <Text style={[styles.detail, { fontFamily: 'Almarai_400Regular', color: colors.mutedForeground, textAlign: align }]}>
              {t('cmTermsNot')}: {match.untouched.join('، ')}
            </Text>
          )}
        </View>
      )}
      <Text style={[styles.detail, { fontFamily: 'Almarai_400Regular', color: colors.mutedForeground, textAlign: align }]}>{t('cmFooter')}</Text>
      {hasMore && (
        <PressableScale
          onPress={() => setOpen(o => !o)}
          role="button"
          aria-expanded={open}
          aria-label={open ? t('cmLess') : t('cmMore')}
          style={[styles.toggle, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
        >
          <Text style={[styles.toggleText, { fontFamily: 'Almarai_400Regular', color: linkColor }]}>{open ? t('cmLess') : t('cmMore')}</Text>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={linkColor} />
        </PressableScale>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: SPACE.md, gap: SPACE.xs, marginTop: SPACE.sm, marginBottom: SPACE.sm },
  title: { fontSize: TYPE.body, fontWeight: '700' },
  line: { fontSize: TYPE.caption, lineHeight: 20 },
  detail: { fontSize: TYPE.caption, lineHeight: 20 },
  toggle: { minHeight: 44, alignItems: 'center', gap: SPACE.xs + 2 },
  toggleText: { fontSize: TYPE.caption, fontWeight: '600' },
});
