// artifacts/mobile/services/statusBarRequests.ts
/**
 * Light status-bar icons are requested, not set. Each focused screen with a dark
 * top under the status bar holds one request; the icons are light while any is
 * held. Setting the style directly on focus and back on blur depends on event
 * order, and the order is wrong for a push: a newly mounted screen's focus
 * effect runs before the navigator blurs the screen it covers, so that screen's
 * "back to default" lands last. A count does not care who goes first.
 * Pure (no react-native import) so `node --test` can load it.
 */
export type BarStyle = 'light-content' | 'dark-content' | 'default';

export function createBarStyleRequests(set: (style: BarStyle) => void) {
  let light = 0;
  let dark = 0;
  // Light wins: a dark band must never be left with dark icons. Dark is for a LIGHT fill under the status bar, where
  // "default" is not enough, because in a dark system theme "default" is light icons.
  const apply = () => set(light > 0 ? 'light-content' : dark > 0 ? 'dark-content' : 'default');
  const hold = (kind: 'light' | 'dark'): (() => void) => {
    if (kind === 'light') light++; else dark++;
    apply();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      if (kind === 'light') light--; else dark--;
      apply();
    };
  };
  return {
    /** Hold a request for light icons; the returned function releases it, once. */
    request: () => hold('light'),
    /** Hold a request for dark icons (a light fill under the bar); released once. */
    requestDark: () => hold('dark'),
  };
}
