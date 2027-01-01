import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useSurface } from '@/components/ui/Surface';
import { lessonAbout } from '@/services/art/lessonAbout';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';

/**
 * «عن الدرس»: says what the lesson is, where it sits in the book and what the book wants a child to learn from it, in the
 * book's own words (`lessonAbout`). It opens for a lesson the child has not played yet and folds up for one they have, so it
 * is there the first time and out of the way on a replay; the header opens and closes it either way. Colours come from
 * `useColors()`, so a corner's theme colours it. Built to be shared: it takes a lesson id and nothing else from a corner.
 */
export function LessonAbout({ lessonId, defaultOpen }: { lessonId: string; defaultOpen: boolean }) {
  const colors = useColors();
  const surface = useSurface();
  const { t, lang, isRTL } = useLanguage();
  const [open, setOpen] = useState(defaultOpen);
  const about = lessonAbout(lessonId, lang);
  if (!about) return null;
  const row = { flexDirection: isRTL ? 'row-reverse' : 'row' } as const;
  const start = { textAlign: isRTL ? 'right' : 'left' } as const;
  return (
    <View style={[surface, { overflow: 'visible' }]}>
      <Pressable
        onPress={() => setOpen(o => !o)}
        accessibilityRole="button"
        aria-expanded={open}
        accessibilityLabel={`${t('artAboutLesson')}: ${about.title}`}
        style={[row, { alignItems: 'center', gap: SPACE.md, padding: SPACE.lg, minHeight: 44 }]}
      >
        <Ionicons name="book-outline" size={20} color={colors.primary} />
        <View style={{ flex: 1, gap: SPACE.xs }}>
          <Text style={[start, { color: colors.primary, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.caption }]}>{t('artAboutLesson')}</Text>
          <Text style={[start, { color: colors.foreground, fontSize: TYPE.body }]}>{about.position}</Text>
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.mutedForeground} />
      </Pressable>
      {open ? (
        <View style={{ paddingHorizontal: SPACE.lg, paddingBottom: SPACE.lg, gap: SPACE.md }}>
          <Text style={{ color: colors.foreground, fontSize: TYPE.body, lineHeight: 26, textAlign: 'right', writingDirection: 'rtl' }}>{about.summary}</Text>
          {about.outcomes.length > 0 ? (
            <View style={{ gap: SPACE.sm, backgroundColor: colors.background, borderRadius: RADIUS.md, padding: SPACE.md }}>
              <Text style={[start, { color: colors.primary, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.caption }]}>{t('artAboutLearn')}</Text>
              {about.outcomes.map(o => (
                <View key={o} style={{ flexDirection: 'row-reverse', gap: SPACE.sm, alignItems: 'flex-start' }}>
                  <Ionicons name="checkmark-circle" size={16} color={colors.primary} style={{ marginTop: 4 }} />
                  <Text style={{ flex: 1, color: colors.foreground, fontSize: TYPE.body, lineHeight: 26, textAlign: 'right', writingDirection: 'rtl' }}>{o}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {lang === 'en' ? <Text style={[start, { color: colors.mutedForeground, fontSize: TYPE.caption }]}>{t('artAboutBookNote')}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}
