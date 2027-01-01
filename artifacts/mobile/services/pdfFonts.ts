/**
 * The faces an export frame draws with, once they are really there.
 *
 * `fonts.ready` alone is not enough on a first export: the font stylesheet may
 * still be downloading (no faces to wait for), and a face starts loading only
 * when layout asks for it. Taking the list too early left the PDF drawn in Arial
 * with the spacing of the real font: wide gaps between Arabic words.
 */
export async function loadedFaces(doc: Document, maxWaitMs: number): Promise<FontFace[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<void>(resolve => { timer = setTimeout(resolve, maxWaitMs); });
  // (FontFaceSet is Set-like; the project's DOM lib typings omit its members.)
  const faces = () => Array.from(doc.fonts as unknown as Iterable<FontFace>);

  const sheets = Array.from(doc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'))
    .filter(link => !link.sheet)
    .map(link => new Promise<void>(resolve => {
      link.addEventListener('load', () => resolve());
      link.addEventListener('error', () => resolve());
    }));
  await Promise.race([Promise.all(sheets), limit]);

  void doc.body.offsetHeight; // lay out now, so the faces the text needs start loading
  await Promise.race([
    Promise.allSettled(faces().filter(f => f.status === 'loading').map(f => f.loaded)),
    limit,
  ]);
  clearTimeout(timer);
  return faces().filter(f => f.status === 'loaded');
}
