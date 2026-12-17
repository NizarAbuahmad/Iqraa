/**
 * Ordering for the student report's saves and loads, pure so `node --test` can
 * pin it (nothing here may import react-native or expo-*).
 *
 * `createSaveLanes`: every control (a skill cell, the note) is a lane. Saves on
 * one lane go out in tap order, so the last tap is the one the server keeps.
 * Only the newest save on a lane decides what the screen shows: if it fails, the
 * control goes back to what the server last confirmed (not to the value before
 * the tap, which an earlier save in the same lane may already have replaced). A
 * `reset` — another semester or student loaded — makes every save still in
 * flight `stale`, so a late answer never writes into the new screen.
 *
 * `createLatestGate`: a load stamps a token; only the newest token may set state.
 */

export type SaveOutcome<V> =
  /** The newest save on its lane, and the server has it. */
  | { kind: 'saved' }
  /** A newer save on the same lane decides what is shown. */
  | { kind: 'superseded' }
  /** The newest save failed: show `confirmed` again (undefined if nothing was ever confirmed). */
  | { kind: 'failed'; confirmed: V | undefined }
  /** The lanes were reset since: the answer belongs to a screen that is gone. */
  | { kind: 'stale' };

export interface SaveLanes<V> {
  /** Start a new screen (semester/student) with what the server just sent. */
  reset(initial?: Iterable<[string, V]>): void;
  save(key: string, value: V, send: () => Promise<unknown>): Promise<SaveOutcome<V>>;
  confirmed(key: string): V | undefined;
  /** Resolves once every save started so far has finished, success or not. */
  settled(): Promise<void>;
}

export function createSaveLanes<V>(): SaveLanes<V> {
  let epoch = 0;
  // One counter for all lanes and epochs, so a sequence number is never reused.
  let counter = 0;
  let confirmed = new Map<string, V>();
  const latest = new Map<string, number>();
  const chains = new Map<string, Promise<void>>();

  return {
    reset(initial = []) {
      epoch += 1;
      confirmed = new Map(initial);
    },
    save(key, value, send) {
      const myEpoch = epoch;
      const seq = ++counter;
      latest.set(key, seq);
      const prev = chains.get(key) ?? Promise.resolve();
      const run = prev.then(async (): Promise<SaveOutcome<V>> => {
        let ok: boolean;
        try {
          await send();
          ok = true;
        } catch {
          ok = false;
        }
        if (epoch !== myEpoch) return { kind: 'stale' };
        if (ok) confirmed.set(key, value);
        if (latest.get(key) !== seq) return { kind: 'superseded' };
        return ok ? { kind: 'saved' } : { kind: 'failed', confirmed: confirmed.get(key) };
      });
      chains.set(key, run.then(() => undefined));
      return run;
    },
    confirmed(key) {
      return confirmed.get(key);
    },
    async settled() {
      await Promise.all([...chains.values()]);
    },
  };
}

export interface LatestGate {
  begin(): number;
  isCurrent(token: number): boolean;
  /** Nothing in flight may land any more (the screen is going away). */
  invalidate(): void;
}

export function createLatestGate(): LatestGate {
  let n = 0;
  return {
    begin: () => ++n,
    isCurrent: token => token === n,
    invalidate: () => {
      n += 1;
    },
  };
}
