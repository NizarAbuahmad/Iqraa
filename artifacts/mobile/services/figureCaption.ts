/**
 * A figure caption, split into what the class reads and where it came from.
 *
 * A book figure with an approved note (`bookFigureNotes.ts`) is captioned with
 * the note, a line break, then the book citation («كتاب الطالب · الفصل الأول ·
 * صفحة ١١»). The note is the explanation the class is meant to read, so every
 * renderer draws it at reading size and keeps the citation small beneath it.
 *
 * A caption with no line break — a bare citation, a photo credit — has no
 * note, and renderers draw it exactly as they always did.
 *
 * Pure and react-free so `node --test` can load it.
 */
export type FigureCaptionParts = { note: string | null; citation: string };

export function splitFigureCaption(caption: string): FigureCaptionParts {
  const at = caption.lastIndexOf('\n');
  if (at < 0) return { note: null, citation: caption };
  const note = caption.slice(0, at).trim();
  const citation = caption.slice(at + 1).trim();
  if (!note || !citation) return { note: null, citation: caption };
  return { note, citation };
}
