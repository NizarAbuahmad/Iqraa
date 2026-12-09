/**
 * The Tools route. Since the four-tab bar (2026-12-08) it is not a tab any more:
 * the same grid lives on Create. The route stays registered, hidden, so every
 * `router.push('/ai-tools')` and a class's «أنشئ مادة جديدة» (which passes
 * `classId`/`gradeIdx`/`subjectIdx`) still lands here.
 */
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { floatingBarReserve } from '@/services/floatingTabBar';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { DEMO_MODE } from '@/services/ai/demoMode';
import { AiSourceBadge } from '@/components/ui/AiSourceBadge';
import { ToolsGrid } from '@/components/tools/ToolsGrid';
import { TYPE } from '@/constants/theme';
import { classToolParamsFromRoute } from '@/services/classToolParams';

export default function AIToolsScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  // Not insets.top: the tab layout's lesson bar sits above this screen and
  // already pays for the status bar.
  const topPad = 16;
  // Set only when the teacher tapped «أنشئ مادة جديدة» inside a class.
  const routeParams = useLocalSearchParams<{ classId?: string; gradeIdx?: string; subjectIdx?: string }>();
  const forClass = classToolParamsFromRoute(routeParams);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: floatingBarReserve(insets.bottom), width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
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

      {/* One flat grid of tools. WORKFLOW still orders the list, and still groups the home screen and command palette. */}
      <View style={styles.section}>
        <ToolsGrid source="tools_tab" forClass={forClass} />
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
  section: { paddingTop: 16, paddingHorizontal: 20 },
  note: { alignItems: 'flex-start', gap: 8, padding: 14, marginBottom: 20 },
  noteText: { flex: 1, fontSize: TYPE.caption, lineHeight: 20 },
});
