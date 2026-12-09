/**
 * The tools grid. One copy: the Tools route (`/ai-tools`, a hidden tab now) and the
 * Create tab both render it, so a tool cannot differ between them.
 *
 * Bold direction (2026-12-09): the six primary teaching tools are colour-blocked
 * tiles in a bento (`services/toolBento.ts`: the quiz tall, slides across), each
 * a `ToolTile` in its concept's colour; every other tool keeps a compact card in
 * the list under it, so nothing in the catalog is dropped.
 *
 * `source` is what `tool_opened` reports, so the two doors stay separable in
 * analytics. `lessonParams` is the lesson the caller shows (Create passes
 * Today's, so a card opens on the lesson the hero names, not on a saved pick that
 * can disagree); without it the saved pick prefills, as the Tools tab always did.
 * `compact` drops the description line and shrinks the icon box of the list's
 * cards — Create uses it on a phone, where the screen is already long.
 */
import React, { useMemo } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { ConceptIcon } from '@/components/ui/Glyph';
import { PressableScale } from '@/components/ui/PressableScale';
import { ToolTile } from '@/components/ui/ToolTile';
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
import { HOMEWORK_TOOL, TAB_TOOLS, type ToolDef } from '@/services/toolCatalog';
import { BENTO_GAP, BENTO_ROW, BENTO_TALL, splitBento } from '@/services/toolBento';

export type ToolsGridProps = {
  source: 'tools_tab' | 'create';
  /** Set when the teacher came from a class's الموارد tab. */
  forClass?: ClassToolParams | null;
  lessonParams?: Record<string, string> | null;
  compact?: boolean;
  /**
   * Draw the homework tile in the bento. Create passes true; the Tools route (`/ai-tools`) does not,
   * because homework is parked in the catalog (`hidden`) and has no card there.
   */
  includeHomework?: boolean;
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

export function ToolsGrid({ source, forClass = null, lessonParams = null, compact = false, includeHomework = false }: ToolsGridProps) {
  const { t, isRTL, lang } = useLanguage();
  const viewportW = useViewportWidth();
  const isDesktop = Platform.OS === 'web' && viewportW >= DESKTOP_BREAKPOINT;
  const newTools = useNewTools();
  const { bento, rest } = useMemo(() => splitBento(TAB_TOOLS, includeHomework ? [HOMEWORK_TOOL] : []), [includeHomework]);

  const rowDir = isRTL ? 'row-reverse' as const : 'row' as const;
  const tile = (id: string, style?: object) => {
    const entry = bento.find(b => b.tool.id === id);
    if (!entry) return null;
    const { tool, slot } = entry;
    const badge = toolBadgeKey(tool, newTools);
    return (
      <ToolTile
        key={tool.id}
        shape={slot}
        color={tool.color}
        icon={tool.icon}
        glyph={tool.glyph}
        title={t((tool.tabTitleKey ?? tool.titleKey) as any)}
        sub={t((tool.tabDescKey ?? tool.descKey) as any)}
        badge={badge ? t(badge as any) : undefined}
        external={!!tool.externalAction}
        externalHint={tool.externalAction ? t('helpVideoOpensInBrowser') : undefined}
        onPress={() => { void launch(tool, lang as 'ar' | 'en', source, forClass, lessonParams); }}
        style={style}
      />
    );
  };

  return (
    <View style={styles.wrap}>
      {/* The bento: quiz tall beside worksheet over lesson plan, slides across, activity beside homework. */}
      <View style={[styles.bento, isDesktop && styles.bentoDesktop, isDesktop && { alignSelf: isRTL ? 'flex-end' : 'flex-start' }]}>
        <View style={[styles.bentoRow, { flexDirection: rowDir }]}>
          {tile('quiz', styles.fillHalf)}
          <View style={styles.bentoColumn}>
            {tile('worksheet', styles.cell)}
            {tile('lesson-plan', styles.cell)}
          </View>
        </View>
        {tile('slides', styles.cell)}
        <View style={[styles.bentoRow, { flexDirection: rowDir }]}>
          {/* Without the homework tile (the Tools route), activity takes the whole row. */}
          {tile('activity', includeHomework ? styles.cellHalf : styles.cellFull)}
          {tile('homework', styles.cellHalf)}
        </View>
      </View>

      {rest.length > 0 ? (
        <View style={[styles.list, isDesktop ? styles.listGrid : styles.listGridPhone, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          {rest.map(tool => (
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
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACE.lg },
  bento: { gap: BENTO_GAP },
  // A bento stretched across a wide desktop column would be a wall of colour.
  // `width` so the block is as wide as its cap, not as narrow as its content once `alignSelf` pulls it to one edge.
  bentoDesktop: { width: '100%', maxWidth: 720 },
  bentoRow: { gap: BENTO_GAP },
  bentoColumn: { flex: 1, gap: BENTO_GAP },
  fillHalf: { flex: 1, height: BENTO_TALL },
  cell: { height: BENTO_ROW },
  cellHalf: { flex: 1, height: BENTO_ROW },
  cellFull: { flex: 1, height: BENTO_ROW },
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
