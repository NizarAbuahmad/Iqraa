import { Stack } from 'expo-router';
import { CornerThemeProvider } from '@/context/CornerTheme';

/** Every screen under /curriculum/arts takes the arts corner's hue (constants/corners.ts). */
export default function ArtsCornerLayout() {
  return (
    <CornerThemeProvider corner="arts">
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
    </CornerThemeProvider>
  );
}
