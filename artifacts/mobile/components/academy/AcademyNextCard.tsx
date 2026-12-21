/**
 * Today's "next lesson in the Academy" card. It names the first unfinished lesson of
 * «أكاديمية إقرأ» and opens it.
 *
 * It renders nothing:
 * - until the device store has been read
 * - once the course is finished
 * - once the teacher has closed the card
 * - when the store could not be read (it fails closed, `academyStorage.ts`)
 * - while the first-run tour is running, so the tour's rings do not land beside it
 */
import React, { useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { SPACE, TYPE } from '@/constants/theme';
import { ICON } from '@/constants/icons';
import { Surface } from '@/components/ui/Surface';
import { Entrance } from '@/components/ui/Entrance';
import { IconTile } from '@/components/ui/IconTile';
import { PressableScale } from '@/components/ui/PressableScale';
import { academyLook } from '@/services/academy';
import { trackEvent } from '@/services/analytics';
import { isTourActive, subscribeTour } from '@/services/tourStore';
import { useAcademy, useAcademyCardOff } from '@/hooks/useAcademy';

/** `entranceIndex`: its place in Today's staggered entry; the card wraps its own `Entrance` so a hidden card leaves no gap. */
export function AcademyNextCard({ entranceIndex }: { entranceIndex: number }) {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const { progress } = useAcademy();
  const { off, close } = useAcademyCardOff();
  const touring = useSyncExternalStore(subscribeTour, isTourActive, isTourActive);
  const next = progress?.next ?? null;
  if (off !== false || !progress || !next || touring) return null;

  const look = academyLook(next, colors.primary);
  const align = isRTL ? 'right' : 'left';
  const row = isRTL ? 'row-reverse' : 'row';

  return (
    <Entrance index={entranceIndex}>
    <Surface style={styles.card}>
      <View style={[styles.row, { flexDirection: row }]}>
        <PressableScale
          // The lesson page tracks `academy_lesson_opened` itself.
          onPress={() => router.push({ pathname: '/academy/[id]', params: { id: next.id } })}
          accessibilityLabel={`${t('academyNextCardLabel')}: ${t(next.titleKey)}`}
          style={[styles.main, { flexDirection: row }]}
        >
          <IconTile icon={look.icon} glyph={look.glyph} color={look.color} size={44} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.mutedForeground, textAlign: align }]}>
              {`${t('academyNextCardLabel')} · ${t('academyProgress', progress.done, progress.total)}`}
            </Text>
            <Text numberOfLines={2} style={[styles.title, { color: colors.foreground, textAlign: align }]}>
              {t(next.titleKey)}
            </Text>
          </View>
        </PressableScale>
        <Pressable
          onPress={() => {
            trackEvent('academy_card_closed', { id: next.id });
            close();
          }}
          hitSlop={8}
          style={styles.close}
          accessibilityRole="button"
          accessibilityLabel={t('academyNextCardDismiss')}
        >
          <Ionicons name="close" size={ICON.lg} color={colors.mutedForeground} />
        </Pressable>
      </View>
    </Surface>
    </Entrance>
  );
}

const styles = StyleSheet.create({
  card: { padding: SPACE.md },
  row: { alignItems: 'center', gap: SPACE.sm },
  main: { flex: 1, alignItems: 'center', gap: SPACE.md, minHeight: 44 },
  label: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption },
  title: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, marginTop: 2 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
