/**
 * Strips what a phone wrote into a photo before the API stores it: the EXIF
 * block (which can hold where it was taken), XMP, IPTC, comments and PNG text
 * chunks. Only bytes around the picture are removed; the picture data is
 * copied as it is, so nothing is re-encoded and quality cannot change.
 *
 * One thing is kept on purpose: a JPEG's orientation. A phone often stores the
 * way the photo is held as an EXIF tag rather than rotating the pixels, so
 * dropping it would show those photos sideways. It is written back as a
 * minimal EXIF block holding that one tag and nothing else.
 *
 * A file that is not a JPEG or a PNG, or one that cannot be walked to its end,
 * is returned exactly as received (as every upload was before this existed).
 *
 * See STATUS.md «Uploaded images keep the metadata the device wrote».
 */

const JPEG_SOI = [0xff, 0xd8];
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const DROPPED_PNG_CHUNKS = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);

function startsWith(buf: Buffer, bytes: number[]): boolean {
  return buf.length >= bytes.length && bytes.every((b, i) => buf[i] === b);
}

/** The EXIF orientation (1-8) in an APP1 payload that starts at "Exif\0\0", or null. */
function readOrientation(seg: Buffer): number | null {
  const tiff = 6;
  if (seg.length < tiff + 8) return null;
  const le = seg.toString("latin1", tiff, tiff + 2) === "II";
  if (!le && seg.toString("latin1", tiff, tiff + 2) !== "MM") return null;
  const u16 = (o: number) => (le ? seg.readUInt16LE(o) : seg.readUInt16BE(o));
  const u32 = (o: number) => (le ? seg.readUInt32LE(o) : seg.readUInt32BE(o));
  if (u16(tiff + 2) !== 42) return null;
  const ifd = tiff + u32(tiff + 4);
  if (ifd + 2 > seg.length) return null;
  const count = u16(ifd);
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > seg.length) return null;
    if (u16(entry) === 0x0112) {
      const value = u16(entry + 8);
      return value >= 1 && value <= 8 ? value : null;
    }
  }
  return null;
}

/** A complete APP1 segment (marker included) holding only an orientation tag. */
function orientationSegment(orientation: number): Buffer {
  const seg = Buffer.alloc(36);
  seg[0] = 0xff;
  seg[1] = 0xe1;
  seg.writeUInt16BE(34, 2);
  seg.write("Exif\0\0", 4, "latin1");
  seg.write("MM", 10, "latin1");
  seg.writeUInt16BE(42, 12);
  seg.writeUInt32BE(8, 14);
  seg.writeUInt16BE(1, 18); // one IFD entry
  seg.writeUInt16BE(0x0112, 20); // tag: orientation
  seg.writeUInt16BE(3, 22); // type: SHORT
  seg.writeUInt32BE(1, 24); // count
  seg.writeUInt16BE(orientation, 28); // value, left-aligned in its 4 bytes
  // bytes 30-31 padding, 32-35: no next IFD
  return seg;
}

function stripJpeg(buf: Buffer): Buffer | null {
  const kept: Buffer[] = [];
  let orientation: number | null = null;
  let pos = 2;
  while (pos < buf.length) {
    if (buf[pos] !== 0xff) return null;
    const marker = buf[pos + 1];
    if (marker === 0xff) {
      pos += 1; // fill byte
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      kept.push(buf.subarray(pos, pos + 2));
      pos += 2;
      continue;
    }
    if (marker === 0xd9) {
      kept.push(buf.subarray(pos));
      return finishJpeg(kept, orientation);
    }
    if (pos + 4 > buf.length) return null;
    const length = buf.readUInt16BE(pos + 2);
    const end = pos + 2 + length;
    if (length < 2 || end > buf.length) return null;
    if (marker === 0xda) {
      // Start of scan: the picture data follows to the end of the file.
      kept.push(buf.subarray(pos));
      return finishJpeg(kept, orientation);
    }
    const segment = buf.subarray(pos, end);
    if (marker === 0xe1) {
      const payload = segment.subarray(4);
      if (payload.toString("latin1", 0, 6) === "Exif\0\0") {
        orientation = orientation ?? readOrientation(payload);
      }
      // EXIF and XMP both live in APP1: neither is kept.
    } else if (marker === 0xed || marker === 0xfe) {
      // IPTC (APP13) and comments: not kept.
    } else {
      kept.push(segment);
    }
    pos = end;
  }
  return null;
}

function finishJpeg(kept: Buffer[], orientation: number | null): Buffer {
  const out: Buffer[] = [Buffer.from(JPEG_SOI)];
  // Orientation 1 is "as stored", the default when the tag is absent.
  const tag = orientation && orientation !== 1 ? orientationSegment(orientation) : null;
  let placed = tag === null;
  kept.forEach((part, i) => {
    out.push(part);
    // The JFIF header (APP0) must stay first, so the tag goes after it.
    if (!placed && i === 0 && part[1] === 0xe0) {
      out.push(tag as Buffer);
      placed = true;
    }
  });
  if (!placed) out.splice(1, 0, tag as Buffer);
  return Buffer.concat(out);
}

function stripPng(buf: Buffer): Buffer | null {
  const out: Buffer[] = [buf.subarray(0, 8)];
  let pos = 8;
  while (pos < buf.length) {
    if (pos + 12 > buf.length) return null;
    const length = buf.readUInt32BE(pos);
    const end = pos + 12 + length;
    if (end > buf.length) return null;
    const type = buf.toString("latin1", pos + 4, pos + 8);
    if (!DROPPED_PNG_CHUNKS.has(type)) out.push(buf.subarray(pos, end));
    pos = end;
  }
  return Buffer.concat(out);
}

export function stripImageMetadata(body: Buffer, contentType: string): Buffer {
  try {
    if (contentType === "image/jpeg" && startsWith(body, JPEG_SOI)) return stripJpeg(body) ?? body;
    if (contentType === "image/png" && startsWith(body, PNG_SIGNATURE)) return stripPng(body) ?? body;
  } catch {
    // A parse that throws is treated like one that fails: store the bytes as received.
  }
  return body;
}
