/**
 * A pre-made sheet's content, loaded when it is opened — the one way the app
 * reaches `@workspace/curriculum/premade`.
 *
 * That manifest holds every sheet whole (3.25 MiB on 2026-12-05). Imported
 * statically it sat in the web entry bundle and pushed the file past Cloudflare
 * Pages' 25 MiB limit, so every web deploy failed. Through `import()` Metro
 * puts it in a chunk of its own, fetched the first time a teacher opens or
 * prints a sheet; lists draw from the small `@workspace/curriculum/premade-index`.
 * `premadeContent.test.ts` fails a static import of the manifest anywhere in
 * the app.
 */
import type { PremadeWorksheet } from '@workspace/curriculum/premade';

let byId: Promise<Map<string, PremadeWorksheet>> | null = null;

/**
 * The sheet with this id, or `undefined` if the manifest has none. Rejects if
 * the chunk could not be fetched (offline on the web); the next call tries
 * again rather than remembering the failure.
 */
export function loadPremadeSheet(id: string): Promise<PremadeWorksheet | undefined> {
  byId ??= import('@workspace/curriculum/premade').then(
    mod => new Map(mod.allPremade().map(sheet => [sheet.id, sheet])),
    error => {
      byId = null;
      throw error;
    },
  );
  return byId.then(sheets => sheets.get(id));
}
