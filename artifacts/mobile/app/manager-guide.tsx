/**
 * «دليل مدير المدرسة» — a public page a principal can be sent before the school starts.
 *
 * Reachable signed out (PUBLIC_ROUTES in `services/routeGating.ts`), like `/legal`.
 * It calls no API and needs no session: the content is `services/managerGuide.ts`.
 */
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { MANAGER_GUIDE, MANAGER_GUIDE_INTRO, MANAGER_GUIDE_TITLE } from '@/services/managerGuide';

export default function ManagerGuideScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { lang, isRTL } = useLanguage();
  const align = isRTL ? 'right' : 'left';
  const topPad = insets.top + (insets.top === 0 ? 16 : 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View
        style={[styles.header, { paddingTop: topPad + 12, backgroundColor: colors.card, borderBottomColor: colors.border }]}
      >
        <View style={styles.capped}>
          {router.canGoBack() ? (
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel={lang === 'ar' ? 'رجوع' : 'Back'}
              style={[styles.backBtn, { alignSelf: isRTL ? 'flex-end' : 'flex-start' }]}
            >
              <Ionicons name={isRTL ? 'arrow-forward' : 'arrow-back'} size={24} color={colors.foreground} />
            </Pressable>
          ) : null}
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: colors.foreground, fontFamily: 'ReadexPro_700Bold', textAlign: align }]}
          >
            {MANAGER_GUIDE_TITLE[lang]}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 60, alignItems: 'center' }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.capped}>
          <Text style={[styles.intro, { color: colors.foreground, fontFamily: 'Almarai_400Regular', textAlign: align }]}>
            {MANAGER_GUIDE_INTRO[lang]}
          </Text>
          {MANAGER_GUIDE.map(section => (
            <View key={section.id} style={styles.section}>
              <Text
                accessibilityRole="header"
                style={[styles.heading, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: align }]}
              >
                {section.title[lang]}
              </Text>
              {section.body[lang].map((paragraph, i) => (
                <Text
                  key={i}
                  style={[styles.paragraph, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: align }]}
                >
                  {paragraph}
                </Text>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 16, borderBottomWidth: StyleSheet.hairlineWidth, alignItems: 'center' },
  capped: { width: '100%', maxWidth: CONTENT_MAX_WIDTH },
  backBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  title: { fontSize: 22 },
  intro: { fontSize: 15, lineHeight: 26 },
  section: { marginTop: 26 },
  heading: { fontSize: 16, marginBottom: 10 },
  paragraph: { fontSize: 15, lineHeight: 27, marginBottom: 10 },
});
