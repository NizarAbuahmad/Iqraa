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
 * WebP loses its EXIF and XMP chunks (orientation kept the same way). HEIC and
 * HEIF cannot be shortened without breaking their offsets, so the bytes of their
 * EXIF and XMP items are overwritten with zeros in place.
 *
 * A file of another type (GIF, audio, PDF), or one that cannot be walked to its
 * end, is returned exactly as received (as every upload was before this existed).
 *
 * See STATUS.md «Uploaded images keep the metadata the device wrote».
 */

const JPEG_SOI = [0xff, 0xd8];
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const DROPPED_PNG_CHUNKS = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);

function startsWith(buf: Buffer, bytes: number[]): boolean {
  return buf.length >= bytes.length && bytes.every((b, i) => buf[i] === b);
}

/** The EXIF orientation (1-8) in a buffer whose TIFF header starts at `tiff` (6 after a JPEG's "Exif\0\0"), or null. */
function readOrientation(seg: Buffer, tiff = 6): number | null {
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

/** A minimal TIFF block (header + one orientation entry), 26 bytes, no "Exif\0\0" prefix. */
function orientationTiff(orientation: number): Buffer {
  const t = Buffer.alloc(26);
  t.write("MM", 0, "latin1");
  t.writeUInt16BE(42, 2);
  t.writeUInt32BE(8, 4);
  t.writeUInt16BE(1, 8);
  t.writeUInt16BE(0x0112, 10);
  t.writeUInt16BE(3, 12);
  t.writeUInt32BE(1, 14);
  t.writeUInt16BE(orientation, 18);
  return t;
}

const WEBP_FLAG_XMP = 0x04;
const WEBP_FLAG_EXIF = 0x08;

/**
 * WebP is a RIFF file: drop its `EXIF` and `XMP ` chunks, clear their flags in
 * `VP8X`, and (when the photo was not stored upright) append one `EXIF` chunk
 * holding only the orientation. Picture chunks are copied untouched.
 */
function stripWebp(buf: Buffer): Buffer | null {
  if (buf.length < 12 || buf.toString("latin1", 0, 4) !== "RIFF" || buf.toString("latin1", 8, 12) !== "WEBP") return null;
  const riffEnd = 8 + buf.readUInt32LE(4);
  if (riffEnd > buf.length || riffEnd < 12) return null;
  const out: Buffer[] = [];
  let orientation: number | null = null;
  let vp8x: Buffer | null = null;
  let pos = 12;
  while (pos < riffEnd) {
    if (pos + 8 > riffEnd) return null;
    const type = buf.toString("latin1", pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    const end = pos + 8 + size + (size & 1);
    if (end > riffEnd) return null;
    if (type === "EXIF") {
      const body = buf.subarray(pos + 8, pos + 8 + size);
      const tiff = body.toString("latin1", 0, 6) === "Exif\0\0" ? 6 : 0;
      orientation = orientation ?? readOrientation(body, tiff);
    } else if (type === "XMP ") {
      // not kept
    } else if (type === "VP8X") {
      if (size < 10) return null;
      const chunk = Buffer.from(buf.subarray(pos, end));
      vp8x = chunk;
      chunk[8] &= ~(WEBP_FLAG_EXIF | WEBP_FLAG_XMP) & 0xff;
      out.push(chunk);
    } else {
      out.push(buf.subarray(pos, end));
    }
    pos = end;
  }
  if (vp8x && orientation && orientation !== 1) {
    const chunk = Buffer.alloc(8 + 26);
    chunk.write("EXIF", 0, "latin1");
    chunk.writeUInt32LE(26, 4);
    orientationTiff(orientation).copy(chunk, 8);
    out.push(chunk);
    (vp8x as Buffer)[8] |= WEBP_FLAG_EXIF;
  }
  const body = Buffer.concat(out);
  const head = Buffer.alloc(12);
  head.write("RIFF", 0, "latin1");
  head.writeUInt32LE(4 + body.length, 4);
  head.write("WEBP", 8, "latin1");
  return Buffer.concat([head, body, buf.subarray(riffEnd)]);
}

/** One ISO box: where it starts, where its payload starts, where it ends. */
function box(buf: Buffer, pos: number, limit: number): { type: string; start: number; body: number; end: number } | null {
  if (pos + 8 > limit) return null;
  let size = buf.readUInt32BE(pos);
  let body = pos + 8;
  if (size === 1) {
    if (pos + 16 > limit) return null;
    const big = buf.readBigUInt64BE(pos + 8);
    if (big > BigInt(limit)) return null;
    size = Number(big);
    body = pos + 16;
  } else if (size === 0) {
    size = limit - pos;
  }
  if (size < body - pos || pos + size > limit) return null;
  return { type: buf.toString("latin1", pos + 4, pos + 8), start: pos, body, end: pos + size };
}

/**
 * HEIC/HEIF keep their EXIF and XMP as items whose bytes sit in `mdat`, found
 * through `iloc`. Moving bytes would break every offset, so the bytes of those
 * items are overwritten with zeros in place: same length, nothing readable. An
 * image's rotation is a property box (`irot`/`imir`), not EXIF, so it survives.
 * Any structure this does not fully understand leaves the file as received.
 */
function stripHeif(buf: Buffer): Buffer | null {
  if (buf.length < 16 || buf.toString("latin1", 4, 8) !== "ftyp") return null;
  let meta: ReturnType<typeof box> = null;
  for (let pos = 0; pos < buf.length; ) {
    const b = box(buf, pos, buf.length);
    if (!b) return null;
    if (b.type === "meta") meta = b;
    pos = b.end;
  }
  if (!meta) return null;
  const inner: Record<string, NonNullable<ReturnType<typeof box>>> = {};
  for (let pos = meta.body + 4; pos < meta.end; ) {
    const b = box(buf, pos, meta.end);
    if (!b) return null;
    inner[b.type] = b;
    pos = b.end;
  }
  const iinf = inner.iinf;
  const iloc = inner.iloc;
  if (!iinf || !iloc) return null;

  // Which items are EXIF or XMP.
  const doomed = new Set<number>();
  const iinfVersion = buf[iinf.body];
  let pos = iinf.body + 4 + (iinfVersion === 0 ? 2 : 4);
  while (pos < iinf.end) {
    const b = box(buf, pos, iinf.end);
    if (!b) return null;
    if (b.type === "infe") {
      const v = buf[b.body];
      if (v < 2) return null;
      let p = b.body + 4;
      const id = v === 2 ? buf.readUInt16BE(p) : buf.readUInt32BE(p);
      p += (v === 2 ? 2 : 4) + 2;
      const itemType = buf.toString("latin1", p, p + 4);
      p += 4;
      if (itemType === "Exif") doomed.add(id);
      else if (itemType === "mime") {
        const nameEnd = buf.indexOf(0, p);
        if (nameEnd < 0 || nameEnd >= b.end) return null;
        const typeEnd = buf.indexOf(0, nameEnd + 1);
        if (typeEnd < 0 || typeEnd > b.end) return null;
        const contentType = buf.toString("latin1", nameEnd + 1, typeEnd).toLowerCase();
        if (contentType.includes("rdf+xml") || contentType.includes("xmp")) doomed.add(id);
      }
    }
    pos = b.end;
  }
  if (doomed.size === 0) return null;

  // Where those items' bytes are.
  const out = Buffer.from(buf);
  const v = buf[iloc.body];
  let p = iloc.body + 4;
  const offsetSize = buf[p] >> 4;
  const lengthSize = buf[p] & 15;
  const baseSize = buf[p + 1] >> 4;
  const indexSize = v >= 1 ? buf[p + 1] & 15 : 0;
  p += 2;
  const readN = (n: number): number => {
    if (n === 0) return 0;
    if (n !== 4 && n !== 8) throw new Error("size");
    const val = n === 4 ? buf.readUInt32BE(p) : Number(buf.readBigUInt64BE(p));
    p += n;
    return val;
  };
  const count = v < 2 ? buf.readUInt16BE(p) : buf.readUInt32BE(p);
  p += v < 2 ? 2 : 4;
  let zeroed = 0;
  for (let i = 0; i < count; i++) {
    const id = v < 2 ? buf.readUInt16BE(p) : buf.readUInt32BE(p);
    p += v < 2 ? 2 : 4;
    let method = 0;
    if (v >= 1) {
      method = buf.readUInt16BE(p) & 15;
      p += 2;
    }
    p += 2; // data reference index
    const base = readN(baseSize);
    const extents = buf.readUInt16BE(p);
    p += 2;
    for (let e = 0; e < extents; e++) {
      if (v >= 1 && indexSize > 0) readN(indexSize);
      const offset = readN(offsetSize);
      const length = readN(lengthSize);
      if (!doomed.has(id)) continue;
      if (method !== 0 || length === 0 || base + offset + length > buf.length) return null;
      out.fill(0, base + offset, base + offset + length);
      zeroed++;
    }
  }
  if (p > iloc.end) return null;
  return zeroed > 0 ? out : null;
}

export function stripImageMetadata(body: Buffer, contentType: string): Buffer {
  try {
    if (contentType === "image/jpeg" && startsWith(body, JPEG_SOI)) return stripJpeg(body) ?? body;
    if (contentType === "image/png" && startsWith(body, PNG_SIGNATURE)) return stripPng(body) ?? body;
    if (contentType === "image/webp") return stripWebp(body) ?? body;
    if (contentType === "image/heic" || contentType === "image/heif") return stripHeif(body) ?? body;
  } catch {
    // A parse that throws is treated like one that fails: store the bytes as received.
  }
  return body;
}
