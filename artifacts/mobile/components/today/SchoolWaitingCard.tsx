/**
 * Today's «مدرستي» card for a school's manager — only while something waits for them
 * (spec 2026-12-04-school-manager-design.md §3 "Entry"). In PR 2 that is join requests;
 * PR 3 adds reviews to the same line (services/schoolFollowUp.ts). A teacher who does
 * not manage, or a manager with nothing waiting, sees nothing. Shared by the phone's
 * Today (PhoneToday) and the desktop workspace; it reads /school/me itself.
 */
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { useMySchool } from '@/hooks/useMySchool';
import { schoolWaitingLine } from '@/services/schoolFollowUp';
import { Surface } from '@/components/ui/Surface';
import { Entrance } from '@/components/ui/Entrance';
import { IconTile } from '@/components/ui/IconTile';
import { PressableScale } from '@/components/ui/PressableScale';
import { ICON } from '@/constants/icons';
import { SPACE, TYPE } from '@/constants/theme';

export function SchoolWaitingCard({ entranceIndex }: { entranceIndex?: number }) {
  const colors = useColors();
  const { isRTL, lang } = useLanguage();
  const { user } = useAuth();
  const { data } = useMySchool(user?.role === 'teacher');
  const line = schoolWaitingLine(data?.waiting, lang === 'ar' ? 'ar' : 'en');
  if (!line) return null;
  const card = (
    <Surface style={styles.card}>
      <PressableScale onPress={() => router.push('/manage-school' as never)} accessibilityLabel={line}
        style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <IconTile icon="people-outline" color={colors.primary} size={44} />
        <Text numberOfLines={2} style={[styles.title, { color: colors.foreground, textAlign: isRTL ? 'right' : 'left' }]}>{line}</Text>
        <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.md} color={colors.mutedForeground} />
      </PressableScale>
    </Surface>
  );
  return entranceIndex === undefined ? card : <Entrance index={entranceIndex}>{card}</Entrance>;
}

const styles = StyleSheet.create({
  card: { padding: SPACE.md },
  row: { alignItems: 'center', gap: SPACE.md, minHeight: 44 },
  title: { flex: 1, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body },
});
