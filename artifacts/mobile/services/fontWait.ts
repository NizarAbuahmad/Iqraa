/**
 * Wait until an export document's webfonts are really there.
 *
 * The export HTML links Almarai/Cairo from Google Fonts. `document.fonts.ready`
 * alone does not wait for them: right after `doc.write` the stylesheet has not
 * arrived, so the document declares no faces, nothing is loading, and `ready`
 * resolves at once. Measured in Chromium, 16–70 ms with `faces=0`. Printing or
 * capturing then does not fail — it silently uses a fallback face, and
 * html2canvas, which measures in one face and paints in another, prints uneven
 * gaps and words run together.
 *
 * So, in order:
 * 1. every stylesheet link has loaded or failed (offline fails fast, and then
 *    the fallback face is used throughout, consistently);
 * 2. layout runs, so the faces the page uses start loading;
 * 3. `fonts.ready`, read only now, settles.
 *
 * Resolves `true` when that happened within `maxWaitMs`, `false` at the
 * ceiling. Never rejects. No DOM types: the suite runs under bare node.
 */

interface StylesheetLink {
  sheet: unknown;
  addEventListener(type: 'load' | 'error', cb: () => void, opts?: { once?: boolean }): void;
}

export interface FontWaitDocument {
  querySelectorAll(selector: string): ArrayLike<StylesheetLink>;
  body: { offsetHeight: number } | null;
  fonts?: { ready: Promise<unknown> };
}

function sheetLoaded(link: StylesheetLink): Promise<void> {
  if (link.sheet) return Promise.resolve();
  return new Promise(resolve => {
    link.addEventListener('load', () => resolve(), { once: true });
    link.addEventListener('error', () => resolve(), { once: true });
  });
}

export async function waitForDocumentFonts(doc: FontWaitDocument, maxWaitMs: number): Promise<boolean> {
  const settle = async () => {
    await Promise.all(Array.from(doc.querySelectorAll('link[rel="stylesheet"]')).map(sheetLoaded));
    // Reading a layout property forces style and layout now, which is what
    // starts the used faces downloading; until then `ready` has nothing to
    // wait for.
    void doc.body?.offsetHeight;
    await doc.fonts?.ready.catch(() => undefined);
    return true;
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const ceiling = new Promise<boolean>(resolve => { timer = setTimeout(() => resolve(false), maxWaitMs); });
  try {
    return await Promise.race([settle(), ceiling]);
  } finally {
    clearTimeout(timer);
  }
}
