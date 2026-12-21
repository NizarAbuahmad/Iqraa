/**
 * Which tabs a user sees, and where the lesson bar shows. Pure, so
 * `node --test` can pin it (services/__tests__/tabVisibility.test.ts);
 * `(tabs)/_layout.tsx` reads it for both the phone tab bar and the desktop
 * sidebar, so the two cannot drift.
 *
 * Since 2026-10-22 a teacher's phone opens on Today, not the chat, and the
 * chat leaves the phone tab bar. Its route stays registered (hidden), so every
 * `router.push('/iqra')` still lands; Today's ask card is the way in. Desktop
 * keeps the chat in the sidebar beside Today.
 *
 * Since 2026-12-08 a teacher has four tabs — Create (the old Today with the
 * tools under it), Classes (`my-classes`, because `(tabs)/classes` would
 * collide with the `/classes` stack screens), Library, Profile. Tools and
 * Messages leave their bar but stay registered, hidden, so every push to them
 * still lands (Messages is one tap from the bell).
 *
 * Since 2026-11-22 the chat is off everywhere (`IQRA_CHAT_ENABLED` in
 * features.ts), so it leaves the desktop sidebar too.
 */
import { IQRA_CHAT_ENABLED } from './features.ts';

export type TabName = 'index' | 'iqra' | 'school' | 'my-classes' | 'curriculum' | 'ai-tools' | 'notifications' | 'profile';
export type NavContext = {
  isTeacher: boolean;
  isDesktop: boolean;
  /** Whether the AI chat is offered at all; defaults to `IQRA_CHAT_ENABLED`. */
  chatEnabled?: boolean;
};

export function tabVisible(name: TabName, { isTeacher, isDesktop, chatEnabled = IQRA_CHAT_ENABLED }: NavContext): boolean {
  switch (name) {
    case 'index': return isTeacher;
    case 'iqra': return isTeacher && isDesktop && chatEnabled;
    case 'school': return !isTeacher;
    case 'my-classes': return isTeacher;
    // Never a tab since 2026-12-08: the grid lives on Create. The route stays registered (hidden).
    case 'ai-tools': return false;
    // A teacher reaches Messages from the bell; students and parents keep the tab.
    case 'notifications': return !isTeacher;
    case 'curriculum':
    case 'profile':
      return true;
  }
}

/** The landing route, under either spelling expo-router reports. */
export function isHomePath(pathname: string): boolean {
  return pathname === '/' || pathname === '/index';
}

/**
 * The lesson bar is for teachers, everywhere except the two screens that carry
 * the lesson themselves: Today (its lesson card) and the chat
 * (CurrentLessonCard). A second copy stacked above either is the same line twice.
 */
export function showLessonBar(pathname: string, { isTeacher }: NavContext): boolean {
  return isTeacher && !isHomePath(pathname) && !pathname.startsWith('/iqra');
}
