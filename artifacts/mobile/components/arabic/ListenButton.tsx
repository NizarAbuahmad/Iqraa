import React from 'react';
import { Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { ICON } from '@/constants/icons';
import { RADIUS } from '@/constants/theme';
import { ARABIC_AUDIO_BASE_URL, ARABIC_AUDIO_REVIEWED, arabicClipAudible } from '@/services/arabic/audioGate';
import { playArabicClip } from '@/services/arabicAudio';

/**
 * Plays one reviewed clip. Draws nothing unless the clip is audible (reviewed and a base URL set), which is nothing
 * today: every activity is answerable by sight alone, so the button is only ever an extra.
 */
export function ListenButton({ slug }: { slug: string }) {
  const colors = useColors();
  const { t } = useLanguage();
  if (!arabicClipAudible(slug, ARABIC_AUDIO_REVIEWED, ARABIC_AUDIO_BASE_URL)) return null;
  return (
    <Pressable
      onPress={() => void playArabicClip(slug)}
      accessibilityRole="button"
      accessibilityLabel={t('arabicListen')}
      style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.md, borderWidth: 2, borderColor: colors.primary }}
    >
      <Ionicons name="volume-high" size={ICON.lg} color={colors.primary} />
    </Pressable>
  );
}
