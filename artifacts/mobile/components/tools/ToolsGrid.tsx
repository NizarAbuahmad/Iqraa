/**
 * The tools grid — every tool on one flat list. One copy: the Tools route
 * (`/ai-tools`, a hidden tab now) and the Create tab both render it, so a card
 * cannot differ between them.
 *
 * `source` is what `tool_opened` reports, so the two doors stay separable in
 * analytics. `lessonParams` is the lesson the caller shows (Create passes
 * Today's, so a card opens on the lesson its band names, not on a saved pick that
 * can disagree); without it the saved pick prefills, as the Tools tab always did.
 * `compact` drops the description line and shrinks the icon box — Create uses it
 * on a phone, where the screen is already long.
 */
import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { ConceptIcon } from '@/components/ui/Glyph';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useViewportWidth } from '@/hooks/useViewportWidth';
import { useNewTools } from '@/hooks/useWhatsNew';
import { DESKTOP_BREAKPOINT } from '@/constants/layout';
import { SPACE, TYPE } from '@/constants/theme';
import { trackEvent } from '@/services/analytics';
import { openGeogebraGraphing } from '@/services/geogebra';
import { pickPrefillParams } from '@/services/lessonPrep';
import { loadLessonPick } from '@/services/lessonContext';
import type { ClassToolParams } from '@/services/classToolParams';
import { readableOn } from '@/services/readableColor';
import { toolBadgeKey } from '@/services/whatsNew';
import { toolLaunchParams } from '@/services/toolLaunch';
import { TAB_TOOLS, type ToolDef } from '@/services/toolCatalog';

export type ToolsGridProps = {
  source: 'tools_tab' | 'create';
  /** Set when the teacher came from a class's الموارد tab. */
  forClass?: ClassToolParams | null;
  lessonParams?: Record<string, string> | null;
  compact?: boolean;
};

async function launch(
  tool: ToolDef,
  lang: 'ar' | 'en',
  source: ToolsGridProps['source'],
  forClass: ClassToolParams | null,
  lessonParams: Record<string, string> | null,
) {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  trackEvent('tool_opened', { toolId: tool.id, source });
  if (tool.externalAction === 'geogebra-graphing') {
    await openGeogebraGraphing();
    return;
  }
  if (!tool.route) return;
  // The saved pick is read only when nothing above it decides the scope.
  const pickParams = forClass || lessonParams ? {} : (pickPrefillParams(await loadLessonPick(), lang) as Record<string, string>);
  router.push({
    pathname: tool.route as any,
    params: toolLaunchParams({ routeParams: tool.routeParams, forClass, lessonParams, pickParams }),
  });
}

function ToolCard({
  tool, source, forClass, lessonParams, compact, phone, badgeKey,
}: {
  tool: ToolDef;
  source: ToolsGridProps['source'];
  forClass: ClassToolParams | null;
  lessonParams: Record<string, string> | null;
  compact: boolean;
  /** Two to a row on a phone; the desktop grid sizes its own columns. */
  phone: boolean;
  /** The card's label: a fixed one, or «جديد» while the tool is new (`toolBadgeKey`). */
  badgeKey?: string;
}) {
  const colors = useColors();
  const { t, isRTL, lang } = useLanguage();
  const surface = useSurface();
  const isExternal = !!tool.externalAction;

  // The icon on top, centred, the way a launcher tile reads.
  return (
    <PressableScale
      onPress={() => { void launch(tool, lang as 'ar' | 'en', source, forClass, lessonParams); }}
      style={[styles.gridCard, phone && styles.gridCardPhone, compact && styles.gridCardCompact, surface]}
    >
      <View style={[styles.gridIconWrap, compact && styles.gridIconWrapCompact, { backgroundColor: tool.color + '1A', borderRadius: 16 }]}>
        <ConceptIcon icon={tool.icon} glyph={tool.glyph} size={compact ? 24 : 32} color={readableOn(tool.color, colors.card, 3)} />
      </View>
      <View style={[styles.gridTitleRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Text style={[styles.cardTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: 'center' }]}>
          {t((tool.tabTitleKey ?? tool.titleKey) as any)}
        </Text>
        {badgeKey && (
          <View style={[styles.badge, { backgroundColor: tool.color + '22' }]}>
            <Text style={[styles.badgeText, { color: readableOn(tool.color, colors.card), fontFamily: 'ReadexPro_600SemiBold' }]}>
              {t(badgeKey as any)}
            </Text>
          </View>
        )}
      </View>
      {!compact && (
        <Text
          style={[styles.cardDesc, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: 'center' }]}
          numberOfLines={2}
        >
          {t((tool.tabDescKey ?? tool.descKey) as any)}
        </Text>
      )}
      {isExternal && <Ionicons name="open-outline" size={14} color={colors.mutedForeground} />}
    </PressableScale>
  );
}

export function ToolsGrid({ source, forClass = null, lessonParams = null, compact = false }: ToolsGridProps) {
  const { isRTL } = useLanguage();
  const viewportW = useViewportWidth();
  const isDesktop = Platform.OS === 'web' && viewportW >= DESKTOP_BREAKPOINT;
  const newTools = useNewTools();

  return (
    <View style={[styles.list, isDesktop ? styles.listGrid : styles.listGridPhone, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      {TAB_TOOLS.map(tool => (
        <ToolCard
          key={tool.id}
          tool={tool}
          source={source}
          forClass={forClass}
          lessonParams={lessonParams}
          compact={compact && !isDesktop}
          phone={!isDesktop}
          badgeKey={toolBadgeKey(tool, newTools)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10, paddingBottom: 8 },
  listGrid: { flexWrap: 'wrap', gap: 14 },
  listGridPhone: { flexWrap: 'wrap', gap: SPACE.md },
  gridCard: {
    flexBasis: '31%',
    flexGrow: 1,
    minWidth: 220,
    alignItems: 'center',
    padding: 20,
    gap: 8,
  },
  // Two to a row: the desktop tile's 220px floor would leave one column on a phone.
  gridCardPhone: { flexBasis: '46%', minWidth: 0, padding: SPACE.lg },
  gridCardCompact: { padding: SPACE.md, gap: SPACE.xs },
  gridIconWrap: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  gridIconWrapCompact: { width: 48, height: 48, marginBottom: 0 },
  gridTitleRow: { alignItems: 'center', justifyContent: 'center', gap: 8, flexWrap: 'wrap' },
  cardTitle: { fontSize: TYPE.body },
  badge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  badgeText: { fontSize: TYPE.dense },
  cardDesc: { fontSize: TYPE.caption, lineHeight: 20 },
});
