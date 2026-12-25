import React from 'react';
import { Pressable, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';

export type ArtsRoom = 'music' | 'art';

/** The arts corner's two rooms, as two chips above the grade chips. Colours come from the corner (`useColors()`). */
export function RoomSwitch({ room, onChange }: { room: ArtsRoom; onChange: (room: ArtsRoom) => void }) {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  return (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: SPACE.sm, paddingHorizontal: SPACE.lg, paddingTop: SPACE.md }}>
      {(['music', 'art'] as const).map(r => {
        const on = r === room;
        return (
          <Pressable
            key={r}
            onPress={() => {
              Haptics.selectionAsync();
              onChange(r);
            }}
            accessibilityRole="button"
            aria-selected={on}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACE.lg, paddingVertical: SPACE.sm, borderRadius: RADIUS.pill, backgroundColor: on ? colors.primary : colors.muted }}
          >
            <Text style={{ color: on ? colors.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
              {r === 'music' ? t('artsRoomMusic') : t('artsRoomArt')}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
