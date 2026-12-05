import { Stack } from 'expo-router';
import { CornerThemeProvider } from '@/context/CornerTheme';

/** Every screen under /curriculum/skills takes the Skills Corner's hue (constants/corners.ts). */
export default function SkillsCornerLayout() {
  return (
    <CornerThemeProvider corner="skills">
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
    </CornerThemeProvider>
  );
}
