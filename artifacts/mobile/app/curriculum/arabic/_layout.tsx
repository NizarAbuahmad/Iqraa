import { Stack } from 'expo-router';
import { CornerThemeProvider } from '@/context/CornerTheme';

/** Every screen under /curriculum/arabic takes the Arabic corner's hue (constants/corners.ts). */
export default function ArabicCornerLayout() {
  return (
    <CornerThemeProvider corner="arabic">
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
    </CornerThemeProvider>
  );
}
