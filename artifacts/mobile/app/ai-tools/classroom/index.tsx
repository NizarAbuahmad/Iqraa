import { TYPE } from '@/constants/theme';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { ACTIVITY_CARDS, ActivityCard, type ActivityFilter, buildBuilderRoute, cardMetaLabel, visibleActivityCards } from '@/services/classroomRouting';
import { arCountPhrase } from '@/services/arCount';
import { ToolHeader } from '@/components/ui/ToolHeader';
import { readableOn } from '@/services/readableColor';
import { palette } from '@/constants/colors';
import { Toast } from '@/components/ui/Toast';

const ACCENT = palette.primary;

type FilterKey = ActivityFilter;

const FILTERS: Array<{ key: FilterKey; labelKey: string }> = [
  { key: 'all',   labelKey: 'marketplaceAll' },
  { key: 'quick', labelKey: 'marketplaceQuick' },
  { key: 'team',  labelKey: 'marketplaceTeam' },
  { key: 'solo',  labelKey: 'marketplaceIndividual' },
];
export default function ClassroomHubScreen() {
  const colors  = useColors();
  const insets  = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const topPad  = insets.top + (insets.top === 0 ? 16 : 0);
  const params  = useLocalSearchParams<{ noActivity?: string }>();

  const [query,  setQuery]  = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [toast, setToast] = useState('');

  useFocusEffect(
    useCallback(() => {
      if (params.noActivity === '1') {
        // A toast, not Alert.alert: react-native-web draws nothing for it, so
        // on the web build this message never appeared.
        setToast(t('buildActivityFirst' as any));
        router.setParams({ noActivity: undefined } as any);
      }
    }, [params.noActivity]),
  );

  const handleSelect = (card: ActivityCard) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push(buildBuilderRoute(card) as any);
  };

  const featured = ACTIVITY_CARDS.find(c => c.isFeatured)!;

  // The featured card is left to the hero only while the hero is on screen
  // (unfiltered, unsearched); otherwise it is listed like any other card.
  const filtered = useMemo(
    () => visibleActivityCards(ACTIVITY_CARDS, filter, query, c => `${t(c.titleKey as any)} ${t(c.descKey as any)}`),
    [filter, query, lang],
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 60, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }} showsVerticalScrollIndicator={false}>

        {/* ── Header ── */}
        <ToolHeader
          topPad={topPad}
          isRTL={isRTL}
          title={lang === 'ar' ? 'أنشطة الحصة' : 'Activity Marketplace'}
          subtitle={lang === 'ar' ? `${arCountPhrase(ACTIVITY_CARDS.length, 'نشاط تفاعلي جاهز', 'نشاطان تفاعليان جاهزان', 'أنشطة تفاعلية جاهزة')} — اختر نشاطاً وابدأ الحصة` : `${ACTIVITY_CARDS.length} interactive activities — pick one and launch in seconds`}
          concept="classroom"
          eyebrow={{ icon: 'storefront-outline', label: t('classroomBadge') }}
        >
          {/* Search */}
          <View style={[styles.searchBar, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Ionicons name="search-outline" size={16} color="rgba(255,255,255,0.7)" />
            <TextInput
              style={[styles.searchInput, { fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}
              placeholder={t('marketplaceSearch' as any)}
              placeholderTextColor="rgba(255,255,255,0.55)"
              value={query}
              onChangeText={setQuery}
            />
            {query.length > 0 && (
              <Pressable onPress={() => setQuery('')}>
                <Ionicons name="close-circle" size={16} color="rgba(255,255,255,0.7)" />
              </Pressable>
            )}
          </View>
        </ToolHeader>

        {/* ── Filter chips ── */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.filterRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }, isRTL && { minWidth: '100%' }]}>
          {FILTERS.map(f => {
            const active = filter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => { setFilter(f.key); Haptics.selectionAsync(); }}
                style={[styles.chip, { backgroundColor: active ? ACCENT : colors.muted, borderColor: active ? ACCENT : colors.controlBorder }]}
              >
                <Text style={[styles.chipText, { color: active ? palette.primaryForeground : colors.mutedForeground, fontFamily: active ? 'ReadexPro_600SemiBold' : 'Almarai_400Regular' }]}>
                  {t(f.labelKey as any)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* ── Featured Activity ── */}
        {filter === 'all' && !query.trim() && (
          <View style={styles.section}>
            <View style={[styles.sectionHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Ionicons name="star" size={14} color={colors.primary} />
              <Text style={[styles.sectionLabel, { color: colors.foreground, fontFamily: 'ReadexPro_700Bold' }]}>
                {t('marketplaceFeatured' as any)}
              </Text>
            </View>
            <Pressable
              onPress={() => handleSelect(featured)}
              style={({ pressed }) => [
                styles.featuredCard,
                { backgroundColor: featured.accentColor, borderRadius: colors.radius, opacity: pressed ? 0.88 : 1 },
              ]}
            >
              <View style={[styles.featuredTop, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Text style={styles.featuredEmoji}>{featured.emoji}</Text>
                <View style={{ flex: 1, marginHorizontal: 16 }}>
                  <Text style={[styles.featuredTitle, { fontFamily: 'ReadexPro_700Bold', textAlign: isRTL ? 'right' : 'left' }]}>
                    {t(featured.titleKey as any)}
                  </Text>
                  <Text style={[styles.featuredDesc, { fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
                    {t(featured.descKey as any)}
                  </Text>
                </View>
                <View style={styles.featuredArrow}>
                  <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color="#fff" />
                </View>
              </View>
              <View style={[styles.featuredMeta, { flexDirection: isRTL ? 'row-reverse' : 'row', borderTopColor: 'rgba(255,255,255,0.2)' }]}>
                <FeaturedPill icon="time-outline"       label={cardMetaLabel(featured.duration, lang)} />
                <FeaturedPill icon="people-outline"     label={cardMetaLabel(featured.groupType, lang)} />
                <FeaturedPill icon="speedometer-outline" label={cardMetaLabel(featured.difficulty, lang)} />
              </View>
            </Pressable>
          </View>
        )}

        {/* ── All Activities ── */}
        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: colors.foreground, fontFamily: 'ReadexPro_700Bold', marginBottom: 12 }]}>
            {filter === 'all' && !query.trim()
              ? t('marketplaceActivities' as any)
              : lang === 'ar' ? arCountPhrase(filtered.length, 'نشاط', 'نشاطان', 'أنشطة') : `${filtered.length} ${filtered.length === 1 ? 'activity' : 'activities'}`}
          </Text>

          {filtered.length === 0 ? (
            <View style={[styles.empty, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>
              <Ionicons name="search-outline" size={32} color={colors.mutedForeground} />
              <Text style={[{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: 14, lineHeight: 22, textAlign: 'center' }]}>
                {lang === 'ar' ? 'لا توجد أنشطة مطابقة لبحثك' : 'No activities match your search'}
              </Text>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              {filtered.map(card => (
                <Pressable
                  key={card.id}
                  onPress={() => handleSelect(card)}
                  style={({ pressed }) => [
                    styles.card,
                    { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius, opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  {/* New badge */}
                  {card.isNew && (
                    <View style={[styles.newBadge, { backgroundColor: readableOn(card.accentColor, '#FFFFFF') }]}>
                      <Text style={[styles.newBadgeText, { fontFamily: 'ReadexPro_600SemiBold' }]}>
                        {t('marketplaceNew' as any)}
                      </Text>
                    </View>
                  )}

                  <View style={[styles.cardTop, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <View style={[styles.iconBadge, { backgroundColor: card.accentColor + '18' }]}>
                      <Text style={{ fontSize: 26 }}>{card.emoji}</Text>
                    </View>
                    <View style={{ flex: 1, marginHorizontal: 14 }}>
                      <Text style={[styles.cardTitle, { color: colors.foreground, fontFamily: 'ReadexPro_700Bold', textAlign: isRTL ? 'right' : 'left' }]}>
                        {t(card.titleKey as any)}
                      </Text>
                      <Text style={[styles.cardDesc, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]} numberOfLines={2}>
                        {t(card.descKey as any)}
                      </Text>
                    </View>
                    <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={readableOn(card.accentColor, colors.card)} style={{ alignSelf: 'center' }} />
                  </View>

                  <View style={[styles.metaRow, { flexDirection: isRTL ? 'row-reverse' : 'row', borderTopColor: colors.border }]}>
                    <MetaPill icon="time-outline"       label={cardMetaLabel(card.duration, lang)}     color={readableOn(card.accentColor, colors.card)} />
                    <MetaPill icon="people-outline"     label={cardMetaLabel(card.groupType, lang)}    color={readableOn(card.accentColor, colors.card)} />
                    <MetaPill icon="speedometer-outline" label={cardMetaLabel(card.difficulty, lang)}  color={readableOn(card.accentColor, colors.card)} />
                  </View>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
      <Toast visible={!!toast} message={toast} onHide={() => setToast('')} />
    </View>
  );
}

function MetaPill({ icon, label, color }: { icon: keyof typeof Ionicons.glyphMap; label: string; color: string }) {
  return (
    <View style={styles.metaPill}>
      <Ionicons name={icon} size={14} color={color} />
      <Text style={[styles.metaPillText, { color, fontFamily: 'ReadexPro_500Medium' }]}>{label}</Text>
    </View>
  );
}

function FeaturedPill({ icon, label }: { icon: keyof typeof Ionicons.glyphMap; label: string }) {
  return (
    <View style={styles.metaPill}>
      <Ionicons name={icon} size={14} color="rgba(255,255,255,0.8)" />
      <Text style={[styles.metaPillText, { color: 'rgba(255,255,255,0.9)', fontFamily: 'ReadexPro_500Medium' }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  searchBar:     { alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.15)' },
  searchInput:   { flex: 1, fontSize: 14, color: '#fff', padding: 0 },
  filterRow:     { paddingHorizontal: 16, paddingVertical: 14, gap: 8 },
  chip:          { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: 1 },
  chipText:      { fontSize: 13 },
  section:       { paddingHorizontal: 16, marginBottom: 8 },
  sectionHeader: { alignItems: 'center', gap: 6, marginBottom: 12 },
  sectionLabel:  { fontSize: TYPE.body },
  // Featured
  featuredCard:  { overflow: 'hidden' },
  featuredTop:   { alignItems: 'center', padding: 20, paddingBottom: 16 },
  featuredEmoji: { fontSize: 44, flexShrink: 0 },
  featuredTitle: { fontSize: 20, color: '#fff', marginBottom: 6 },
  featuredDesc:  { fontSize: 13, color: 'rgba(255,255,255,0.95)', lineHeight: 18 },
  featuredArrow: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 18, flexShrink: 0 },
  featuredMeta:  { borderTopWidth: 1, paddingHorizontal: 20, paddingVertical: 12, gap: 18 },
  // Cards
  card:          { borderWidth: 1, overflow: 'hidden' },
  cardTop:       { alignItems: 'flex-start', padding: 16, paddingBottom: 12 },
  iconBadge:     { width: 54, height: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  cardTitle:     { fontSize: 16, marginBottom: 4 },
  cardDesc:      { fontSize: 13, lineHeight: 18 },
  metaRow:       { borderTopWidth: 1, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', gap: 16 },
  metaPill:      { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaPillText:  { fontSize: 11 },
  newBadge:      { position: 'absolute', top: 12, right: 12, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, zIndex: 1 },
  newBadgeText:  { fontSize: 10, color: '#fff' },
  empty:         { alignItems: 'center', justifyContent: 'center', gap: 10, padding: 40, borderWidth: 1 },
});
