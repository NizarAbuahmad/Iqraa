/**
 * The note above the worksheet's lesson card when the paper was opened from a
 * quiz's results: «ورقة علاجية: تركّز على أخطاء الصف». It says what the paper
 * is for, offers a way back to the plain worksheet (state only: it never
 * touches a saved item), and, when the last generation fell back to the
 * offline generator, says that this paper is NOT aimed at the class's
 * mistakes. The offline path ignores them on purpose (see STATUS log
 * «Remedial worksheet»), and the content looks the same either way.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';
import { ICON } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { readableOn } from '@/services/readableColor';

export interface RemedialBannerProps {
  /** The tool's concept colour. */
  accent: string;
  /** The last generation on this screen was the offline sample. */
  offline: boolean;
  /** Back to the plain worksheet. Changes screen state only. */
  onClear: () => void;
}

export function RemedialBanner({ accent, offline, onClear }: RemedialBannerProps) {
  const colors = useColors();
  const surface = useSurface();
  const { t, isRTL } = useLanguage();
  const ink = readableOn(accent, colors.card);
  const align = isRTL ? 'right' : 'left';
  return (
    <View role="note" style={[surface, styles.card]}>
      <View style={[styles.head, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Ionicons name="locate-outline" size={ICON.lg} color={ink} />
        <Text style={[styles.title, { color: ink, textAlign: align }]}>{t('remedialBannerTitle')}</Text>
      </View>
      <Text style={[styles.body, { color: colors.foreground, textAlign: align }]}>{t('remedialBannerBody')}</Text>
      {offline ? (
        <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('remedialOfflineNote')}</Text>
      ) : null}
      <PressableScale
        onPress={onClear}
        accessibilityLabel={t('remedialBannerClear')}
        style={[styles.clear, { borderColor: ink, alignSelf: isRTL ? 'flex-end' : 'flex-start' }]}
      >
        <Text style={[styles.clearText, { color: ink }]}>{t('remedialBannerClear')}</Text>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: SPACE.lg, gap: SPACE.sm },
  head: { alignItems: 'center', gap: SPACE.sm },
  title: { flex: 1, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, lineHeight: 24 },
  body: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 22 },
  note: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, lineHeight: 22 },
  clear: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: SPACE.lg,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
  },
  clearText: { fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.label },
});
