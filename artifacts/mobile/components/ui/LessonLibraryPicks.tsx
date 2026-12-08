import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { allPremade } from '@workspace/curriculum/premade';
import { usePremadeReady, premadeOrEmpty } from '@/services/usePremadeReady';
import { ICON } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { RESOURCE_KIND_ICON, RESOURCE_KIND_LABEL } from '@/constants/resourceKind';
import { SHELF_COLOR } from '@/constants/shelfLook';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { isTeacherRole, useAuth } from '@/context/AuthContext';
import { IconTile } from '@/components/ui/IconTile';
import { listLibraryChecked, type LibraryItem } from '@/services/libraryApi';
import { buildResourceCatalog, shelfOf, type ResourceItem } from '@/services/resourceCatalog';
import { resolveLessonPrepContext } from '@/services/lessonPrep';
import {
  RELATED_EVENTS,
  lessonLibraryPicks,
  libraryLessonParams,
  libraryOpenedProps,
  libraryShownProps,
} from '@/services/relatedMaterials';
import { trackEvent } from '@/services/analytics';
import { openExternal } from '@/services/externalLinks';
import { printPremadeSheet } from '@/services/openResource';

/**
 * The library's ready-made resources for the lesson a material was just made
 * for — staff uploads (videos, infographics, sheets…) and the frozen practice
 * sheets, joined by the lesson's KB id. Book QR codes are filed by book page,
 * not by lesson, so they are reached through «view all», not listed here.
 *
 * Draws nothing when there is no lesson, nothing is filed under it, or the
 * load fails: this is a suggestion, and an empty or broken box under a
 * finished worksheet would only be in the way.
 */
export function LessonLibraryPicks({
  lessonId,
  fromToolId,
  isRTL,
}: {
  lessonId?: string | null;
  /** The tool whose result this sits under — for the analytics events only. */
  fromToolId: string;
  isRTL: boolean;
}) {
  const colors = useColors();
  const { t, lang } = useLanguage();
  const { user } = useAuth();
  const isAr = lang === 'ar';
  const gradeId = useMemo(
    () => (lessonId ? resolveLessonPrepContext(lessonId, lang)?.gradeId ?? null : null),
    [lessonId, lang],
  );

  const [uploaded, setUploaded] = useState<{ gradeId: string; rows: LibraryItem[] } | null>(null);
  useEffect(() => {
    if (!gradeId) return;
    let live = true;
    void listLibraryChecked(gradeId).then(rows => {
      // A failed load still shows the ready-made sheets; it just has no uploads.
      if (live) setUploaded({ gradeId, rows: rows ?? [] });
    });
    return () => { live = false; };
  }, [gradeId]);

  const premadeReady = usePremadeReady();
  const picks = useMemo(() => {
    if (!gradeId || !lessonId) return { shown: [] as ResourceItem[], total: 0 };
    const catalog = buildResourceCatalog({
      uploaded: uploaded?.gradeId === gradeId ? uploaded.rows : [],
      premade: premadeOrEmpty(premadeReady, allPremade).filter(sheet => sheet.gradeId === gradeId),
      qr: [],
    });
    return lessonLibraryPicks(catalog, lessonId);
  }, [gradeId, lessonId, uploaded, premadeReady]);

  // Once per lesson drawn, and only once its uploads have loaded: an early
  // event on the sheets alone would undercount `shown` for that lesson.
  const reported = useRef<string | null>(null);
  const loaded = uploaded?.gradeId === gradeId && premadeReady;
  useEffect(() => {
    if (!lessonId || !loaded || picks.shown.length === 0 || reported.current === lessonId) return;
    reported.current = lessonId;
    trackEvent(RELATED_EVENTS.libraryShown, libraryShownProps(fromToolId, lessonId, picks));
  }, [lessonId, loaded, picks, fromToolId]);

  if (!gradeId || !lessonId || picks.shown.length === 0) return null;

  const dir = isRTL ? 'row-reverse' : 'row';
  const align = isRTL ? 'right' : 'left';
  const canViewSheet = isTeacherRole(user?.role);

  const openItem = (item: ResourceItem, position: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    trackEvent(RELATED_EVENTS.libraryOpened, libraryOpenedProps(fromToolId, lessonId, item, position));
    const title = isAr ? item.titleAr : item.titleEn;
    if (item.url) void openExternal(item.url);
    else if (item.actions.includes('print')) {
      // The viewer lives under the teacher-only /workspace; anyone else prints.
      if (canViewSheet) router.push({ pathname: '/workspace/view' as never, params: { premade: item.nativeId } });
      else void printPremadeSheet(item.nativeId, title, isAr);
    }
  };

  const openLibrary = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    trackEvent(RELATED_EVENTS.libraryViewAll, { fromToolId, lessonId, total: picks.total });
    router.push({ pathname: '/curriculum/resources' as never, params: libraryLessonParams(lessonId, gradeId) });
  };

  return (
    <View style={styles.wrap}>
      <View style={{ flexDirection: dir, alignItems: 'center', gap: SPACE.sm }}>
        <Ionicons name="library-outline" size={ICON.lg} color={colors.primary} />
        <Text style={[styles.title, { flex: 1, color: colors.foreground, textAlign: align }]}>
          {t('lessonLibraryTitle')}
        </Text>
      </View>
      {picks.shown.map((item, index) => {
        const shelf = shelfOf(item);
        const tint = shelf ? SHELF_COLOR[shelf] : colors.primary;
        return (
          <Pressable
            key={item.key}
            onPress={() => openItem(item, index + 1)}
            accessibilityRole="button"
            accessibilityLabel={`${t(RESOURCE_KIND_LABEL[item.kind])} — ${isAr ? item.titleAr : item.titleEn}`}
            style={({ pressed }) => [
              styles.row,
              { flexDirection: dir, backgroundColor: colors.secondary, borderColor: colors.border, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <IconTile icon={RESOURCE_KIND_ICON[item.kind]} color={tint} size={36} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={2} style={[styles.rowTitle, { color: colors.foreground, textAlign: align }]}>
                {isAr ? item.titleAr : item.titleEn}
              </Text>
              <Text style={[styles.rowKind, { color: colors.mutedForeground, textAlign: align }]}>
                {t(RESOURCE_KIND_LABEL[item.kind])}
              </Text>
            </View>
            <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.sm} color={colors.mutedForeground} />
          </Pressable>
        );
      })}
      <Pressable
        onPress={openLibrary}
        accessibilityRole="link"
        style={({ pressed }) => [styles.all, { flexDirection: dir, opacity: pressed ? 0.7 : 1 }]}
      >
        <Text style={[styles.allText, { color: colors.primary }]}>{t('lessonLibraryViewAll', picks.total > picks.shown.length ? picks.total : 0)}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: SPACE.sm },
  title: { fontSize: TYPE.body, fontFamily: 'ReadexPro_600SemiBold' },
  row: {
    alignItems: 'center',
    gap: SPACE.md,
    minHeight: 44,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  rowTitle: { fontSize: TYPE.label, fontFamily: 'ReadexPro_500Medium' },
  rowKind: { fontSize: TYPE.dense, fontFamily: 'Almarai_400Regular', marginTop: SPACE.xxs },
  all: { alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingVertical: SPACE.xs },
  allText: { fontSize: TYPE.label, fontFamily: 'ReadexPro_600SemiBold' },
});
