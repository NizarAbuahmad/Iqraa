import { SPACE, TYPE } from '@/constants/theme';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CONCEPTS, ICON, type Concept } from '@/constants/icons';
import { ConceptIcon } from './Glyph';
import { readableOn } from '@/services/readableColor';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import {
  getRelatedToolIds,
  getToolById,
  type HomeToolId,
} from '@/services/homeAiTools';
import { RELATED_EVENTS, relatedToolNav, relatedToolOpenedProps } from '@/services/relatedMaterials';
import { trackEvent } from '@/services/analytics';
import { LessonLibraryPicks } from './LessonLibraryPicks';

type Props = {
  /** Tool that was just generated */
  toolId?: HomeToolId | string;
  topic: string;
  /**
   * The KB id of the lesson the material was made for. Shows the library's
   * resources filed under it, and opens the related tools on it by id rather
   * than re-grounding `topic`. Absent (a unit or semester paper) leaves both
   * to the title, as before.
   */
  lessonId?: string | null;
  isRTL?: boolean;
};

/**
 * Post-generation recommendations: the library's ready-made resources for the
 * same lesson first, then the related tools to make next.
 */
export function RelatedResourcesPanel({ toolId = 'lesson-plan', topic, lessonId, isRTL }: Props) {
  const colors = useColors();
  const { t, lang, isRTL: ctxRtl } = useLanguage();
  const rtl = isRTL ?? ctxRtl;
  const related = getRelatedToolIds(toolId);

  const openTool = (id: HomeToolId, via: 'chip' | 'create-all' = 'chip') => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    trackEvent(RELATED_EVENTS.toolOpened, relatedToolOpenedProps(String(toolId), id, lessonId, via));
    const nav = relatedToolNav(id, topic, lang, lessonId);
    router.push({ pathname: nav.pathname as any, params: nav.params });
  };

  const createAll = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (related.length === 0) return;
    openTool(related[0], 'create-all');
  };

  return (
    <View
      style={[
        styles.wrap,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name="checkmark-circle" size={ICON.lg} color={colors.success} />
        <Text
          style={[
            styles.done,
            { flex: 1, color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: rtl ? 'right' : 'left' },
          ]}
        >
          {toolId === 'lesson-plan'
            ? (lang === 'ar' ? 'خطة الدرس جاهزة.' : 'Lesson plan created.')
            : t('relatedResourcesDone')}
        </Text>
      </View>
      <LessonLibraryPicks lessonId={lessonId} fromToolId={String(toolId)} isRTL={rtl} />
      <Text
        style={[
          styles.hint,
          { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: rtl ? 'right' : 'left' },
        ]}
      >
        {t('relatedResourcesHint')}
      </Text>

      <View style={[styles.grid, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        {related.map(id => {
          const tool = getToolById(id);
          const label = lang === 'ar' ? tool.labelAr : tool.labelEn;
          // The tool's own drawing and colour (CONCEPTS), as on the Tools tab. Its
          // `emoji` is for chat text: the quiz's tick emoji read as "done".
          const concept: Concept | undefined = (CONCEPTS as Record<string, Concept>)[id];
          return (
            <Pressable
              key={id}
              onPress={() => openTool(id)}
              style={({ pressed }) => [
                styles.chip,
                {
                  flexDirection: rtl ? 'row-reverse' : 'row',
                  backgroundColor: colors.secondary,
                  borderColor: colors.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              {concept ? (
                <ConceptIcon
                  icon={concept.icon}
                  glyph={concept.glyph}
                  size={ICON.md}
                  color={readableOn(concept.color, colors.secondary, 3)}
                />
              ) : null}
              <Text style={[styles.chipText, { color: colors.foreground, fontFamily: 'ReadexPro_500Medium' }]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable
        onPress={createAll}
        style={({ pressed }) => [
          styles.createAll,
          {
            backgroundColor: colors.primary,
            opacity: pressed ? 0.88 : 1,
            flexDirection: rtl ? 'row-reverse' : 'row',
          },
        ]}
      >
        <Text style={[styles.createAllText, { color: colors.primaryForeground, fontFamily: 'ReadexPro_600SemiBold' }]}>
          {t('relatedCreateAll')}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: 20,
    marginTop: 8,
    marginBottom: 8,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
  },
  done: { fontSize: TYPE.body },
  hint: { fontSize: TYPE.body, lineHeight: 22, marginBottom: 2 },
  grid: { flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    gap: SPACE.xs,
  },
  chipText: { fontSize: 13 },
  createAll: {
    marginTop: 4,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
  },
  // No colour here: the label takes colors.primaryForeground, as the fill is
  // colors.primary — light in dark mode, where white was all but invisible.
  createAllText: { fontSize: 14 },
});
