/**
 * The teaching-strategies library («دليل استراتيجيات التدريس»): a teacher reads
 * how to teach a lesson differently — strategies, assessment habits, class
 * management and current trends. Search by word, filter by area, open an
 * article ([id].tsx). What the strategies are, and how they are searched,
 * lives in services/teachingStrategies.ts so it can be tested.
 *
 * Teacher-only like every route outside `NON_TEACHER_ROUTES`. Nothing here
 * generates, so the header carries no demo/live badge.
 */
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { ToolHeader } from '@/components/ui/ToolHeader';
import { ChipGroup } from '@/components/generator/ChipGroup';
import { IconTile } from '@/components/ui/IconTile';
import { PressableScale } from '@/components/ui/PressableScale';
import { Entrance } from '@/components/ui/Entrance';
import { useSurface } from '@/components/ui/Surface';
import { ICON, ICON_DISPLAY, conceptOf } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { readableOn } from '@/services/readableColor';
import { localizeDigits } from '@/services/whiteboardModel';
import {
  GROUP_SIZE_LABEL,
  STRATEGIES,
  STRATEGY_CATEGORIES,
  categoryOf,
  ltrFormulas,
  strategiesFor,
  type StrategyCategoryId,
} from '@/services/teachingStrategies';

type Filter = 'all' | StrategyCategoryId;

const ACCENT = conceptOf('teaching-strategies').color;
const ADVISOR = conceptOf('teaching-methods');

export default function TeachingStrategiesScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, lang, isRTL } = useLanguage();
  const surface = useSurface();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [focused, setFocused] = useState(false);

  const align = { textAlign: isRTL ? 'right' : 'left' } as const;
  const row = { flexDirection: isRTL ? 'row-reverse' : 'row' } as const;
  const accentText = readableOn(ACCENT, colors.card);

  const options = useMemo(
    () => [
      { id: 'all' as const, label: t('strategiesAll') },
      ...STRATEGY_CATEGORIES.map(c => ({ id: c.id, label: c.title[lang] })),
    ],
    [t, lang],
  );
  const shown = useMemo(
    () => strategiesFor(STRATEGIES, filter === 'all' ? null : filter, query, lang),
    [filter, query, lang],
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ToolHeader
        title={t('toolStrategiesTitle')}
        subtitle={t('strategiesSubtitle')}
        concept="teaching-strategies"
        sourceBadge={false}
        topPad={insets.top}
        isRTL={isRTL}
      />
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + SPACE.page }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.column}>
          <View
            style={[
              styles.search,
              row,
              { backgroundColor: colors.card, borderColor: focused ? accentText : colors.border },
            ]}
          >
            <Ionicons name="search-outline" size={ICON.lg} color={colors.mutedForeground} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder={t('strategiesSearchPlaceholder')}
              placeholderTextColor={colors.mutedForeground}
              accessibilityLabel={t('strategiesSearchPlaceholder')}
              returnKeyType="search"
              style={[
                styles.searchInput,
                { color: colors.foreground, textAlign: align.textAlign, writingDirection: isRTL ? 'rtl' : 'ltr' },
                Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
              ]}
            />
            {query ? (
              <Pressable
                onPress={() => setQuery('')}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={t('faqSearchClear')}
              >
                <Ionicons name="close-circle" size={ICON.lg} color={colors.mutedForeground} />
              </Pressable>
            ) : null}
          </View>

          <ChipGroup
            label={t('strategiesCategoryLabel')}
            options={options}
            selected={new Set<Filter>([filter])}
            onToggle={id => setFilter(id)}
            single
            min={1}
            accent={ACCENT}
          />

          {shown.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="search-outline" size={ICON_DISPLAY[1]} color={colors.mutedForeground} />
              <Text style={[styles.emptyTitle, { color: colors.foreground }]}>{t('strategiesNoResults')}</Text>
              <Text style={[styles.emptyHint, { color: colors.mutedForeground }]}>{t('strategiesNoResultsHint')}</Text>
            </View>
          ) : (
            <View style={styles.list}>
              {shown.map((s, i) => {
                const cat = categoryOf(s.category);
                // Two short lines, so a phone never wraps one onto a leading «·».
                const meta = `${localizeDigits(t('strategiesMinutes', s.minutes[0], s.minutes[1]), lang)} · ${GROUP_SIZE_LABEL[s.groupSize][lang]}`;
                return (
                  <Entrance key={s.id} index={Math.min(i, 8)}>
                    <PressableScale
                      onPress={() => router.push({ pathname: '/teaching-strategies/[id]', params: { id: s.id } })}
                      accessibilityLabel={s.title[lang]}
                      accessibilityHint={s.summary[lang]}
                      style={[styles.card, surface, row]}
                    >
                      <IconTile icon={cat.icon} color={ACCENT} size={44} />
                      <View style={styles.cardText}>
                        <Text style={[styles.cardTitle, align, { color: colors.foreground }]}>{ltrFormulas(s.title[lang], lang)}</Text>
                        <Text style={[styles.cardSummary, align, { color: colors.mutedForeground }]}>{ltrFormulas(s.summary[lang], lang)}</Text>
                        <Text style={[styles.cardMeta, align, { color: accentText }]}>{cat.title[lang]}</Text>
                        <Text style={[styles.cardMeta, align, { color: colors.mutedForeground }]}>{meta}</Text>
                      </View>
                      <Ionicons
                        name={isRTL ? 'chevron-back' : 'chevron-forward'}
                        size={ICON.lg}
                        color={colors.mutedForeground}
                      />
                    </PressableScale>
                  </Entrance>
                );
              })}
            </View>
          )}

          {/* The library explains; «اقترح طريقة تدريس» picks one method for one lesson. Each points to the other. */}
          <PressableScale
            onPress={() => router.push('/ai-tools/teaching-methods')}
            accessibilityLabel={t('strategiesAdvisorTitle')}
            accessibilityHint={t('strategiesAdvisorBody')}
            style={[styles.card, surface, row]}
          >
            <IconTile icon={ADVISOR.icon} color={ADVISOR.color} size={44} />
            <View style={styles.cardText}>
              <Text style={[styles.cardTitle, align, { color: colors.foreground }]}>{t('strategiesAdvisorTitle')}</Text>
              <Text style={[styles.cardSummary, align, { color: colors.mutedForeground }]}>{t('strategiesAdvisorBody')}</Text>
            </View>
            <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.lg} color={colors.mutedForeground} />
          </PressableScale>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { padding: SPACE.lg },
  // Matches the FAQ column so the page does not sprawl on a desktop browser.
  column: { width: '100%', maxWidth: 760, alignSelf: 'center', gap: SPACE.lg },
  search: {
    alignItems: 'center',
    gap: SPACE.sm,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACE.md,
    minHeight: 48,
  },
  searchInput: { flex: 1, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, paddingVertical: SPACE.md },
  list: { gap: SPACE.md },
  card: { alignItems: 'center', gap: SPACE.md, padding: SPACE.lg, borderRadius: RADIUS.lg, minHeight: 44 },
  cardText: { flex: 1, gap: SPACE.xs },
  cardTitle: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg, lineHeight: 26 },
  cardSummary: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.label, lineHeight: 22 },
  cardMeta: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption },
  empty: { alignItems: 'center', gap: SPACE.sm, paddingVertical: SPACE.page },
  emptyTitle: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg, textAlign: 'center' },
  emptyHint: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.label, textAlign: 'center' },
});
