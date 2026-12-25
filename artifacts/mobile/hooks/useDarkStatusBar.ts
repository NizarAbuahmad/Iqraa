import { useCallback } from 'react';
import { Platform, StatusBar } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { createBarStyleRequests } from '@/services/statusBarRequests';

const requests = createBarStyleRequests(style => StatusBar.setBarStyle(style));

/**
 * Dark status-bar icons while this screen is focused. For a screen whose LIGHT fill sits under the status bar (a
 * live-game team's yellow): in a light system theme the default already is dark icons, but in a dark one it is
 * light icons, which vanish on the fill. A light request (`useLightStatusBar`) outranks this one. No-op on web.
 */
export function useDarkStatusBar(enabled = true): void {
  useFocusEffect(useCallback(() => {
    if (Platform.OS === 'web' || !enabled) return;
    return requests.requestDark();
  }, [enabled]));
}
