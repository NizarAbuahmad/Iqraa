/**
 * Opens the tool a teacher came for from www.iqrra.com/academy, once, after sign-up
 * and setup. Spec: docs/superpowers/specs/2026-12-08-public-academy-design.md §4.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { nextFromUrl, pendingAction } from '@/services/pendingDestination';
import {
  clearPending,
  loadPending,
  pendingSnapshot,
  savePending,
  subscribePending,
} from '@/services/pendingDestinationStore';

// Read at module load, before the root gate can replace a signed-in visitor's
// /register with Today and take the query string with it.
let captured: string | null =
  Platform.OS === 'web' && typeof window !== 'undefined' ? nextFromUrl(window.location.href) : null;

export function usePendingSnapshot(): string | null | undefined {
  return useSyncExternalStore(subscribePending, pendingSnapshot, pendingSnapshot);
}

export function usePendingDestination(): void {
  const { user, isLoading, gradeSetupSkipped } = useAuth();
  const pathname = usePathname();
  const pending = usePendingSnapshot();

  useEffect(() => {
    if (captured) {
      void savePending(captured);
      captured = null; // saved once: a remount (Fast Refresh) must not put a consumed destination back
    } else void loadPending();
  }, []);

  const action = pendingAction({ user, pathname, isLoading, gradeSetupSkipped, pending });
  const kind = action.kind;
  const path = action.kind === 'go' ? action.path : null;

  useEffect(() => {
    if (kind === 'discard') void clearPending();
    if (kind === 'go' && path) {
      void clearPending(); // first, so a re-render cannot push twice
      router.push(path as never);
    }
  }, [kind, path]);
}
