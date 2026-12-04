import React from 'react';
import { Text } from 'react-native';
import { useLanguage } from '@/context/LanguageContext';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';

export default function MusicRoomPlaceholder() {
  const surface = useSurface();
  const { isRTL } = useLanguage();
  return (
    <CornerFrame title="Music" subtitle="">
      <PressableScale style={[surface, { padding: 16 }]}>
        <Text style={{ textAlign: isRTL ? 'right' : 'left' }}>Music room</Text>
      </PressableScale>
    </CornerFrame>
  );
}
