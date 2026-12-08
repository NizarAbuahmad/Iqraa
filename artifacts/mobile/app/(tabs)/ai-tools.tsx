import React from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ConceptIcon } from '@/components/ui/Glyph';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useViewportWidth } from '@/hooks/useViewportWidth';
import { CONTENT_MAX_WIDTH, DESKTOP_BREAKPOINT } from '@/constants/layout';
import { DEMO_MODE } from '@/services/ai/demoMode';
import { AiSourceBadge } from '@/components/ui/AiSourceBadge';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';
import { SPACE, TYPE } from '@/constants/theme';
import { openGeogebraGraphing } from '@/services/geogebra';
import { trackEvent } from '@/services/analytics';
import { pickPrefillParams } from '@/services/lessonPrep';
import { loadLessonPick } from '@/services/lessonContext';
import { classToolParamsFromRoute, type ClassToolParams } from '@/services/classToolParams';
import { readableOn } from '@/services/readableColor';
import { toolBadgeKey } from '@/services/whatsNew';
import { useNewTools } from '@/hooks/useWhatsNew';
import {
  TAB_TOOLS,
  type ToolDef,
} from '@/services/toolCatalog';


async function runToolAction(tool: ToolDef, lang: 'ar' | 'en', forClass: ClassToolParams | null) {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  trackEvent('tool_opened', { toolId: tool.id, source: 'tools_tab' });
  if (tool.externalAction === 'geogebra-graphing') {
    await openGeogebraGraphing();
    return;
  }
  // Arrived from a class: the class decides the scope, so the global "current
  // lesson" below is skipped — it can belong to another subject, and a topic
  // from one subject under another's indices is refused as a conflict.
  // Explicit routeParams still win.
  if (tool.route && forClass) {
    router.push({ pathname: tool.route as any, params: { ...forClass, ...tool.routeParams } });
    return;
  }
  if (tool.route) {
    // Prefill from the global "current lesson" so a tool opened from the hub
    // already knows the teacher's context (set on home / in chat). Explicit
    // routeParams always win; the teacher can still change it in the tool —
    // that change stays local to the material being generated.
    const pick = await loadLessonPick();
    // The lesson's own grade and subject travel with its title — see
    // `pickPrefillParams`. An explicit `routeParams.topic` still wins whole:
    // the pick's grade must not ride along with somebody else's topic.
    const prefill: Record<string, string> = tool.routeParams?.topic
      ? {}
      : pickPrefillParams(pick, lang) as Record<string, string>;
    router.push({ pathname: tool.route as any, params: { ...prefill, ...tool.routeParams } });
  }
}

function ToolCard({
  tool,
  isRTL,
  colors,
  t,
  phone,
  forClass,
  badgeKey,
}: {
  tool: ToolDef;
  isRTL: boolean;
  colors: ReturnType<typeof useColors>;
  t: (key: any) => string;
  /** Two to a row on a phone; the desktop grid sizes its own columns. */
  phone?: boolean;
  /** Set when the teacher came from a class's الموارد tab. */
  forClass: ClassToolParams | null;
  /** The card's label: a fixed one, or «جديد» while the tool is new (`toolBadgeKey`). */
  badgeKey?: string;
}) {
  const isExternal = !!tool.externalAction;
  const { lang } = useLanguage();
  const surface = useSurface();

  // One card on every size: the icon on top, centred, the way a launcher tile
  // reads. A left-icon/right-text row left the icon and chevron stranded at
  // opposite edges of mostly empty space once it was stretched across a tile.
  return (
    <PressableScale
      onPress={() => { void runToolAction(tool, lang, forClass); }}
      style={[styles.gridCard, phone && styles.gridCardPhone, surface]}
    >
      <View style={[styles.gridIconWrap, { backgroundColor: tool.color + '1A', borderRadius: 16 }]}>
        <ConceptIcon icon={tool.icon} glyph={tool.glyph} size={32} color={readableOn(tool.color, colors.card, 3)} />
      </View>
      <View style={[styles.gridTitleRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Text style={[styles.cardTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, textAlign: 'center' }]}>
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
      <Text
        style={[styles.cardDesc, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: 'center' }]}
        numberOfLines={2}
      >
        {t((tool.tabDescKey ?? tool.descKey) as any)}
      </Text>
      {isExternal && <Ionicons name="open-outline" size={14} color={colors.mutedForeground} />}
    </PressableScale>
  );
}

export default function AIToolsScreen() {
  const colors = useColors();
  const { t, isRTL, lang } = useLanguage();
  // Not insets.top: the tab layout's lesson bar (or the slim bell header a
  // parent/student gets) sits above this screen and already pays for the
  // status bar, so adding it again left a blank band under that bar.
  const topPad = 16;
  const viewportW = useViewportWidth();
  const isDesktop = Platform.OS === 'web' && viewportW >= DESKTOP_BREAKPOINT;
  // Set only when the teacher tapped «أنشئ مادة جديدة» inside a class.
  const routeParams = useLocalSearchParams<{ classId?: string; gradeIdx?: string; subjectIdx?: string }>();
  const forClass = classToolParamsFromRoute(routeParams);
  const newTools = useNewTools();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 120, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.header, { paddingTop: topPad + 16, backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.foreground, fontFamily: 'ReadexPro_700Bold', textAlign: isRTL ? 'right' : 'left' }]}>
          {t('aiTools')}
        </Text>
        {DEMO_MODE ? (
          <AiSourceBadge isRTL={isRTL} />
        ) : (
          <View style={[styles.aiBadge, { backgroundColor: colors.primary + '18', borderRadius: 20, alignSelf: isRTL ? 'flex-end' : 'flex-start', flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Ionicons name="sparkles-outline" size={14} color={colors.primary} />
            <Text style={[styles.aiBadgeText, { color: colors.primary, fontFamily: 'ReadexPro_600SemiBold' }]}>
              {t('poweredByAI')}
            </Text>
          </View>
        )}
        <Text style={[styles.subtitle, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
          {t('aiToolsSubtitle')}
        </Text>
      </View>

      {/* One flat grid of tools. The library left it on 2026-10-08: it has its
          own tab, and a card here was a second door to the same room. The before/during/after headings were
          dropped 2026-09-25: with a dozen tools they cost scrolling without
          helping a teacher choose. WORKFLOW still orders the list, and still
          groups the home screen and command palette. */}
      <View style={[styles.section, { paddingTop: 16 }]}>
        <View
          style={[
            styles.list,
            isDesktop ? styles.listGrid : styles.listGridPhone,
            { flexDirection: isRTL ? 'row-reverse' : 'row' },
          ]}
        >
          {TAB_TOOLS.map(tool => (
            <ToolCard
              key={tool.id}
              tool={tool}
              isRTL={isRTL}
              colors={colors}
              t={t}
              phone={!isDesktop}
              forClass={forClass}
              badgeKey={toolBadgeKey(tool, newTools)}
            />
          ))}
        </View>
      </View>

      {DEMO_MODE && (
        <View style={[styles.note, { backgroundColor: colors.muted, borderRadius: colors.radius, marginHorizontal: 20, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Ionicons name="information-circle" size={16} color={colors.mutedForeground} />
          <Text style={[styles.noteText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
            {t('aiToolsNote')}
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 20, borderBottomWidth: 1 },
  title: { fontSize: 28, marginBottom: 8 },
  aiBadge: { alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, marginBottom: 10 },
  aiBadgeText: { fontSize: TYPE.dense },
  subtitle: { fontSize: TYPE.body, lineHeight: 23 },
  section: { paddingTop: 8 },
  sectionTitle: {
    fontSize: TYPE.caption,
    textTransform: 'uppercase',
    marginBottom: 10,
    paddingHorizontal: 20,
  },
  list: { paddingHorizontal: 20, gap: 10, paddingBottom: 8 },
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
  gridIconWrap: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  gridTitleRow: { alignItems: 'center', justifyContent: 'center', gap: 8, flexWrap: 'wrap' },
  cardTitle: { fontSize: TYPE.body },
  badge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  badgeText: { fontSize: TYPE.dense },
  cardDesc: { fontSize: TYPE.caption, lineHeight: 20 },
  note: { alignItems: 'flex-start', gap: 8, padding: 14, marginBottom: 20 },
  noteText: { flex: 1, fontSize: TYPE.caption, lineHeight: 20 },
});
