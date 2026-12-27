/**
 * «اقتراحاتي» — the teacher's own «اقترح ميزة» ideas, each with the status and the one-line reply an
 * admin gave it (api-server `GET /feedback/mine`). Opening it marks the answered ones as seen, which
 * clears the dot on Profile. Read-only: a new idea is sent from «اقترح ميزة».
 */
import React, { useEffect } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { BackButton } from '@/components/ui/BackButton';
import { useSurface } from '@/components/ui/Surface';
import { MY_IDEAS_KEY, MY_IDEAS_SUMMARY_KEY, getMyIdeas, ideaStatusLabel, markMyIdeasSeen } from '@/services/ideaReplies';

export default function MySuggestionsScreen() {
  const colors = useColors();
  const surface = useSurface();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const queryClient = useQueryClient();
  const align = isRTL ? 'right' : 'left';
  const language: 'ar' | 'en' = lang === 'ar' ? 'ar' : 'en';

  const { data, isLoading, isError, refetch } = useQuery({ queryKey: MY_IDEAS_KEY, queryFn: getMyIdeas, staleTime: 0 });

  // Once the list is on screen the answers have been seen: clear the Profile dot. Failure is silent (the dot stays).
  useEffect(() => {
    if (!data || !data.some(i => i.unseen)) return;
    void markMyIdeasSeen()
      .then(() => queryClient.invalidateQueries({ queryKey: MY_IDEAS_SUMMARY_KEY }))
      .catch(() => {});
  }, [data, queryClient]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.header, { paddingTop: insets.top + (insets.top === 0 ? 14 : 8), backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <View style={[styles.headerRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <BackButton color={colors.foreground} />
          <Text style={[styles.title, { color: colors.foreground, textAlign: align, flex: 1 }]}>{t('ideaRepliesTitle')}</Text>
        </View>
        <Text style={[styles.subtitle, { color: colors.mutedForeground, textAlign: align }]}>{t('ideaRepliesSubtitle')}</Text>
      </View>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 40 }]}>
        <View style={styles.column}>
          {isLoading ? (
            <ActivityIndicator color={colors.primary} />
          ) : isError ? (
            <View style={styles.center}>
              <Text style={[styles.note, { color: colors.mutedForeground }]}>{t('ideaRepliesError')}</Text>
              <Pressable onPress={() => { void refetch(); }} accessibilityRole="button" style={[styles.retry, { borderColor: colors.border, borderRadius: colors.radius }]}>
                <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_500Medium' }}>{t('ideaRepliesRetry')}</Text>
              </Pressable>
            </View>
          ) : !data || data.length === 0 ? (
            <Text style={[styles.note, { color: colors.mutedForeground }]}>{t('ideaRepliesEmpty')}</Text>
          ) : (
            data.map(idea => (
              <View key={idea.id} style={[styles.card, surface]}>
                <View style={[styles.cardTop, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <View style={[styles.chip, { borderColor: colors.border }]}>
                    <Text style={[styles.chipText, { color: colors.foreground }]}>{ideaStatusLabel(idea.status, language)}</Text>
                  </View>
                  {idea.unseen ? (
                    <View style={[styles.newChip, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                      <View aria-hidden style={[styles.dot, { backgroundColor: colors.primary }]} />
                      <Text style={[styles.chipText, { color: colors.primary }]}>{t('ideaRepliesNewReply')}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.idea, { color: colors.foreground, textAlign: align }]} numberOfLines={6}>{idea.comment}</Text>
                {idea.reply ? (
                  <View style={[styles.reply, { borderColor: colors.border, backgroundColor: colors.background }]}>
                    <Text style={[styles.replyLabel, { color: colors.mutedForeground, textAlign: align }]}>{t('ideaRepliesFromTeam')}</Text>
                    <Text style={[styles.replyText, { color: colors.foreground, textAlign: align }]}>{idea.reply}</Text>
                  </View>
                ) : null}
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1, gap: 4 },
  headerRow: { alignItems: 'center', gap: 8 },
  title: { fontFamily: 'ReadexPro_600SemiBold', fontSize: 20 },
  subtitle: { fontFamily: 'Almarai_400Regular', fontSize: 13, lineHeight: 20 },
  body: { padding: 16, alignItems: 'center' },
  column: { width: '100%', maxWidth: 640, gap: 12 },
  center: { alignItems: 'center', gap: 12, paddingVertical: 24 },
  note: { fontFamily: 'Almarai_400Regular', fontSize: 14, lineHeight: 22, textAlign: 'center' },
  retry: { borderWidth: 1, paddingHorizontal: 16, paddingVertical: 12, minHeight: 44, justifyContent: 'center' },
  card: { padding: 16, gap: 12 },
  cardTop: { alignItems: 'center', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 },
  chipText: { fontFamily: 'ReadexPro_500Medium', fontSize: 12 },
  newChip: { alignItems: 'center', gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  idea: { fontFamily: 'Almarai_400Regular', fontSize: 14, lineHeight: 22 },
  reply: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  replyLabel: { fontFamily: 'ReadexPro_500Medium', fontSize: 12 },
  replyText: { fontFamily: 'Almarai_400Regular', fontSize: 14, lineHeight: 22 },
});
