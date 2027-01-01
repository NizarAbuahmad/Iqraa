/**
 * Passes a value to the next screen without putting it in the web address.
 * Analytics and screen recording collect addresses (query string included)
 * whatever the on-screen masking does, so a name or an email travels here, not
 * in route params. Kept in sessionStorage on web as well, so a reload of the
 * receiving screen still has it; on native the map is enough.
 */
const memory = new Map<string, string>();
const PREFIX = '@iqra_handoff:';

export function setHandoff(key: string, value: string): void {
  memory.set(key, value);
  try {
    globalThis.sessionStorage?.setItem(PREFIX + key, value);
  } catch {
    // Storage blocked or full: the map still holds it for this page load.
  }
}

export function getHandoff(key: string): string {
  const held = memory.get(key);
  if (held !== undefined) return held;
  try {
    return globalThis.sessionStorage?.getItem(PREFIX + key) ?? '';
  } catch {
    return '';
  }
}
