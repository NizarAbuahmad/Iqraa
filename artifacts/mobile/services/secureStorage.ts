/**
 * Platform-aware secure storage.
 *
 * - Native (iOS/Android): delegates to expo-secure-store (encrypted keychain/keystore).
 * - Web: falls back to `localStorage`.
 *
 * **The web target is production.** This comment used to say it was "only used
 * for Replit preview / development simulation", and that stopped being true when
 * `deploy.yml` began publishing `artifacts/mobile/dist` to Cloudflare Pages as
 * app.iqrra.com. Corrected 2026-09-16; the security review of 2026-09-16 (M-1)
 * lists fixing this sentence as the cheapest of its four options precisely
 * because someone reading it would conclude the exposure below is hypothetical.
 *
 * It is not. `localStorage` is readable by any script on the origin, so an XSS
 * on app.iqrra.com can read the session tokens stored here (the refresh token
 * lasts `WEB_REFRESH_TTL_MS`, 7 days, in `api-server/src/lib/refreshPolicy.ts`).
 * Since 2026-12-12 `public/_headers` carries a `script-src` that names where
 * script may run from (no inline, no eval), which stops an injected script or
 * inline handler from running at all — it narrows the way in, it does not make
 * this store safe. What belongs here is not misleading the next reader.
 */
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  return SecureStore.getItemAsync(key);
}

export async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try { localStorage.setItem(key, value); } catch { /* ignore */ }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

export async function deleteItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try { localStorage.removeItem(key); } catch { /* ignore */ }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}
