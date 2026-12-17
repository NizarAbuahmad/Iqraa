// e2e/academy/frames.mjs — pure helpers for the recorder, kept free of Playwright so a test can load them.
import { SCALE, VIEWPORT } from './dims.mjs';

/** Pixel size of a JPEG, read from its start-of-frame header; null when the bytes are not a JPEG with one. */
export function jpegSize(buf) {
  if (!buf || buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker === 0xff) { i++; continue; } // fill byte
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; } // no length
    const len = buf.readUInt16BE(i + 2);
    // SOF0..SOF15 except DHT (c4), JPG (c8) and DAC (cc)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}

/**
 * Chrome can send a first screencast frame at a partial size (780x301 seen) while the page is still being laid out.
 * libx264 with yuv420p refuses an odd height, and a part-sized frame would be a flash of a different picture anyway,
 * so only frames of exactly viewport x scale are kept (every frame is still acknowledged by the caller).
 */
export function isFullFrame(buf) {
  const size = jpegSize(buf);
  return !!size && size.width === VIEWPORT.width * SCALE && size.height === VIEWPORT.height * SCALE;
}

/** The init script a lesson runs before the app loads, or null when it has none. */
export const lessonInitScript = (lesson) => (typeof lesson?.initScript === 'string' && lesson.initScript ? lesson.initScript : null);
