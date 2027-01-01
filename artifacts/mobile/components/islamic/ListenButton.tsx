import React from 'react';
import { Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { ICON } from '@/constants/icons';
import { RADIUS } from '@/constants/theme';
import { ISLAMIC_AUDIO_BASE_URL, ISLAMIC_AUDIO_REVIEWED, islamicClipAudible } from '@/services/islamic/audioGate';
import { playIslamicClip } from '@/services/islamicAudio';

/** Plays one reviewed clip. Draws nothing unless the clip is audible: every activity is answerable by sight alone. */
export function ListenButton({ slug }: { slug: string }) {
  const colors = useColors();
  const { t } = useLanguage();
  if (!islamicClipAudible(slug, ISLAMIC_AUDIO_REVIEWED, ISLAMIC_AUDIO_BASE_URL)) return null;
  return (
    <Pressable
      onPress={() => void playIslamicClip(slug)}
      accessibilityRole="button"
      accessibilityLabel={t('islamicListen')}
      style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.md, borderWidth: 2, borderColor: colors.primary }}
    >
      <Ionicons name="volume-high" size={ICON.lg} color={colors.primary} />
    </Pressable>
  );
}
