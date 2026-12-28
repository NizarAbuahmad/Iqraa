import { Stack } from 'expo-router';
import { CornerThemeProvider } from '@/context/CornerTheme';

/** Every screen under /curriculum/islamic takes the Islamic education corner's hue (constants/corners.ts). */
export default function IslamicCornerLayout() {
  return (
    <CornerThemeProvider corner="islamic">
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
    </CornerThemeProvider>
  );
}
