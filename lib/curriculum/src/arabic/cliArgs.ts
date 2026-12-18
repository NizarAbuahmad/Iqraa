// Tiny argument reader for the Arabic audio scripts. Script-only: not exported from the package index.

/** The value after `name`. Undefined if the flag is absent; throws if it is present with nothing after it. */
export function flagValue(args: readonly string[], name: string): string | undefined {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  if (v === undefined || v.startsWith('--')) throw new Error(`${name} needs a value`);
  return v;
}
