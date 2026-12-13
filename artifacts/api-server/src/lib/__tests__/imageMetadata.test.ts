/**
 * What this guards: a photo a student or teacher uploads can carry where it was
 * taken (EXIF GPS), and the API stored the bytes as received. `stripImageMetadata`
 * removes that from JPEG and PNG without touching the picture data, and keeps a
 * JPEG's orientation so phone photos do not show up sideways.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { stripImageMetadata } from "../imageMetadata.ts";

function segment(marker: number, payload: Buffer): Buffer {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
}

/** EXIF payload in the given byte order: orientation, plus a GPS-looking marker string. */
function exif(orientation: number, littleEndian: boolean): Buffer {
  const tiff = Buffer.alloc(8 + 2 + 12 + 4);
  const w16 = (v: number, o: number) => (littleEndian ? tiff.writeUInt16LE(v, o) : tiff.writeUInt16BE(v, o));
  const w32 = (v: number, o: number) => (littleEndian ? tiff.writeUInt32LE(v, o) : tiff.writeUInt32BE(v, o));
  tiff.write(littleEndian ? "II" : "MM", 0, "latin1");
  w16(42, 2);
  w32(8, 4);
  w16(1, 8);
  w16(0x0112, 10);
  w16(3, 12);
  w32(1, 14);
  w16(orientation, 18);
  return Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff, Buffer.from("GPSLatitude=31.95N", "latin1")]);
}

const SCAN = Buffer.from([0xff, 0xda, 0x00, 0x04, 0x01, 0x02, 0x11, 0x22, 0x33, 0xff, 0xd9]);
const DQT = segment(0xdb, Buffer.from([0, 1, 2, 3]));
const JFIF = segment(0xe0, Buffer.from("JFIF\0\x01\x01\0\0\x01\0\x01\0\0", "latin1"));

function jpeg(...parts: Buffer[]): Buffer {
  return Buffer.concat([Buffer.from([0xff, 0xd8]), ...parts, DQT, SCAN]);
}

const text = (b: Buffer) => b.toString("latin1");

describe("stripImageMetadata: JPEG", () => {
  it("removes EXIF (with its GPS), XMP, IPTC and comments", () => {
    const input = jpeg(
      JFIF,
      segment(0xe1, exif(1, false)),
      segment(0xe1, Buffer.from("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta GPS/>", "latin1")),
      segment(0xed, Buffer.from("Photoshop 3.0\0IPTC-city", "latin1")),
      segment(0xfe, Buffer.from("taken at home", "latin1")),
    );
    const out = stripImageMetadata(input, "image/jpeg");
    for (const needle of ["GPSLatitude", "xmpmeta", "IPTC-city", "taken at home", "Exif"]) {
      assert.ok(!text(out).includes(needle), `still holds ${needle}`);
    }
    assert.ok(out.length < input.length);
  });

  it("leaves the picture data and the other segments byte for byte", () => {
    const input = jpeg(JFIF, segment(0xe1, exif(1, true)));
    const out = stripImageMetadata(input, "image/jpeg");
    assert.deepEqual(out, Buffer.concat([Buffer.from([0xff, 0xd8]), JFIF, DQT, SCAN]));
  });

  it("keeps the orientation, and nothing else of the EXIF, in either byte order", () => {
    for (const littleEndian of [false, true]) {
      const out = stripImageMetadata(jpeg(JFIF, segment(0xe1, exif(6, littleEndian))), "image/jpeg");
      assert.ok(!text(out).includes("GPSLatitude"));
      const at = out.indexOf(Buffer.from("Exif\0\0", "latin1"));
      assert.ok(at > 0, "an orientation block is written");
      // JFIF stays first, the orientation block directly after it.
      assert.equal(out.indexOf(JFIF), 2);
      assert.equal(out[at - 4], 0xff);
      assert.equal(out[at - 3], 0xe1);
      // "Exif\0\0" (6) + TIFF header (8) + count (2) + tag, type, count (8) = the value.
      assert.equal(out.readUInt16BE(at + 6 + 8 + 2 + 2 + 2 + 4), 6, "value sits where a reader looks");
      assert.deepEqual(out.subarray(out.length - SCAN.length), SCAN);
    }
  });

  it("writes no orientation block when the photo is already upright", () => {
    const out = stripImageMetadata(jpeg(segment(0xe1, exif(1, false))), "image/jpeg");
    assert.ok(!out.includes(Buffer.from("Exif", "latin1")));
  });

  it("returns a truncated or non-JPEG body unchanged", () => {
    const cut = jpeg(segment(0xe1, exif(1, false))).subarray(0, 12);
    assert.equal(stripImageMetadata(cut, "image/jpeg"), cut);
    const notJpeg = Buffer.from("not an image at all");
    assert.equal(stripImageMetadata(notJpeg, "image/jpeg"), notJpeg);
  });
});

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "latin1");
  data.copy(out, 8);
  return out; // the CRC is not checked by the stripper, and it is not rewritten
}

describe("stripImageMetadata: PNG", () => {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = chunk("IHDR", Buffer.alloc(13, 1));
  const idat = chunk("IDAT", Buffer.from("pixels"));
  const iend = chunk("IEND", Buffer.alloc(0));

  it("drops text, EXIF and time chunks and keeps the rest", () => {
    const input = Buffer.concat([
      sig,
      ihdr,
      chunk("tEXt", Buffer.from("Location\0Amman")),
      chunk("eXIf", Buffer.from("MM GPS")),
      chunk("tIME", Buffer.alloc(7)),
      chunk("iCCP", Buffer.from("profile")),
      idat,
      iend,
    ]);
    const out = stripImageMetadata(input, "image/png");
    assert.deepEqual(out, Buffer.concat([sig, ihdr, chunk("iCCP", Buffer.from("profile")), idat, iend]));
  });

  it("returns a truncated PNG unchanged", () => {
    const cut = Buffer.concat([sig, ihdr, idat]).subarray(0, 40);
    assert.equal(stripImageMetadata(cut, "image/png"), cut);
  });
});

describe("stripImageMetadata: everything else", () => {
  it("does not touch other content types, even with a JPEG's bytes", () => {
    const body = jpeg(segment(0xe1, exif(1, false)));
    assert.equal(stripImageMetadata(body, "audio/webm"), body);
    assert.equal(stripImageMetadata(body, "application/pdf"), body);
  });
});

// ---- WebP and HEIC ----

function riffChunk(type: string, payload: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.write(type, 0, "latin1");
  head.writeUInt32LE(payload.length, 4);
  return Buffer.concat([head, payload, payload.length & 1 ? Buffer.alloc(1) : Buffer.alloc(0)]);
}

function webp(chunks: Buffer[]): Buffer {
  const body = Buffer.concat(chunks);
  const head = Buffer.alloc(12);
  head.write("RIFF", 0, "latin1");
  head.writeUInt32LE(4 + body.length, 4);
  head.write("WEBP", 8, "latin1");
  return Buffer.concat([head, body]);
}

const PIXELS = Buffer.from("PIXELDATA-1234567");

describe("stripImageMetadata: WebP", () => {
  it("drops EXIF and XMP, clears their flags, keeps the picture and the orientation", () => {
    const vp8x = Buffer.alloc(10);
    vp8x[0] = 0x08 | 0x04 | 0x10; // EXIF + XMP + alpha
    const exifPayload = Buffer.concat([Buffer.from("GPS-SECRET-LOCATION"), Buffer.alloc(1)]);
    const input = webp([
      riffChunk("VP8X", vp8x),
      riffChunk("VP8 ", PIXELS),
      riffChunk("EXIF", exif(6, true)),
      riffChunk("XMP ", Buffer.from("<x:xmpmeta>GPS-XMP</x:xmpmeta>")),
      riffChunk("EXIF", exifPayload),
    ]);
    const out = stripImageMetadata(input, "image/webp");
    assert.ok(!out.includes("GPS-SECRET-LOCATION"));
    assert.ok(!out.includes("GPS-XMP"));
    assert.ok(out.includes(PIXELS));
    assert.equal(out.toString("latin1", 0, 4), "RIFF");
    assert.equal(out.readUInt32LE(4), out.length - 8);
    const flags = out[12 + 8];
    assert.equal(flags & 0x10, 0x10, "alpha flag kept");
    assert.equal(flags & 0x08, 0x08, "EXIF flag set again for the orientation chunk");
    assert.equal(flags & 0x04, 0, "XMP flag cleared");
    const at = out.indexOf("EXIF");
    assert.equal(out.readUInt32LE(at + 4), 26);
    assert.equal(out.readUInt16BE(at + 8 + 18), 6);
  });

  it("writes no EXIF chunk when the photo is upright, and clears both flags", () => {
    const vp8x = Buffer.alloc(10);
    vp8x[0] = 0x08;
    const input = webp([riffChunk("VP8X", vp8x), riffChunk("VP8 ", PIXELS), riffChunk("EXIF", exif(1, false))]);
    const out = stripImageMetadata(input, "image/webp");
    assert.ok(!out.includes("EXIF"));
    assert.equal(out[12 + 8] & 0x0c, 0);
    assert.ok(out.includes(PIXELS));
  });

  it("returns a truncated or foreign file unchanged", () => {
    const good = webp([riffChunk("VP8 ", PIXELS)]);
    const cut = good.subarray(0, good.length - 5);
    assert.equal(stripImageMetadata(cut, "image/webp"), cut);
    const junk = Buffer.from("not a webp at all, just text");
    assert.equal(stripImageMetadata(junk, "image/webp"), junk);
  });
});

function isoBox(type: string, payload: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(8 + payload.length, 0);
  head.write(type, 4, "latin1");
  return Buffer.concat([head, payload]);
}

/** A tiny HEIC: item 1 = picture, item 2 = Exif, item 3 = XMP; all bytes live in mdat. */
function heic(): { file: Buffer; picture: Buffer } {
  const picture = Buffer.from("HEVC-PICTURE-BYTES");
  const exifItem = Buffer.from("\0\0\0\0Exif-GPS-LOCATION-HERE");
  const xmpItem = Buffer.from("<x:xmpmeta>XMP-SECRET</x:xmpmeta>");
  const infe = (id: number, type: string, extra = Buffer.alloc(0)) => {
    const p = Buffer.alloc(4 + 2 + 2 + 4);
    p[0] = 2;
    p.writeUInt16BE(id, 4);
    p.write(type, 8, "latin1");
    return isoBox("infe", Buffer.concat([p, extra]));
  };
  const iinfPayload = Buffer.concat([
    Buffer.from([0, 0, 0, 0, 0, 3]),
    infe(1, "hvc1"),
    infe(2, "Exif"),
    infe(3, "mime", Buffer.from("\0application/rdf+xml\0")),
  ]);
  const ftyp = isoBox("ftyp", Buffer.from("heic\0\0\0\0mif1heic"));
  const build = (mdatStart: number) => {
    const row = (id: number, off: number, len: number) => {
      const e = Buffer.alloc(2 + 2 + 2 + 4 + 4);
      e.writeUInt16BE(id, 0);
      e.writeUInt16BE(0, 2);
      e.writeUInt16BE(1, 4);
      e.writeUInt32BE(off, 6);
      e.writeUInt32BE(len, 10);
      return e;
    };
    const ilocPayload = Buffer.concat([
      Buffer.from([0, 0, 0, 0, 0x44, 0x00, 0, 3]),
      row(1, mdatStart, picture.length),
      row(2, mdatStart + picture.length, exifItem.length),
      row(3, mdatStart + picture.length + exifItem.length, xmpItem.length),
    ]);
    return isoBox("meta", Buffer.concat([Buffer.alloc(4), isoBox("iinf", iinfPayload), isoBox("iloc", ilocPayload)]));
  };
  const metaLen = build(0).length;
  const mdatStart = ftyp.length + metaLen + 8;
  const file = Buffer.concat([ftyp, build(mdatStart), isoBox("mdat", Buffer.concat([picture, exifItem, xmpItem]))]);
  return { file, picture };
}

describe("stripImageMetadata: HEIC", () => {
  it("zeroes the Exif and XMP items in place and leaves the picture and the layout alone", () => {
    const { file, picture } = heic();
    const out = stripImageMetadata(file, "image/heic");
    assert.equal(out.length, file.length);
    assert.ok(!out.includes("GPS-LOCATION"));
    assert.ok(!out.includes("XMP-SECRET"));
    assert.ok(out.includes(picture));
    const at = file.indexOf(picture);
    assert.deepEqual(out.subarray(0, at), file.subarray(0, at), "everything before mdat's payload is unchanged");
  });

  it("works for image/heif too, and leaves a file with no Exif item as received", () => {
    const { file } = heic();
    assert.ok(!stripImageMetadata(file, "image/heif").includes("GPS-LOCATION"));
    const plain = Buffer.concat([isoBox("ftyp", Buffer.from("heic\0\0\0\0mif1")), isoBox("mdat", Buffer.from("x"))]);
    assert.equal(stripImageMetadata(plain, "image/heic"), plain);
  });

  it("returns a damaged file unchanged", () => {
    const { file } = heic();
    const cut = file.subarray(0, file.length - 20);
    assert.equal(stripImageMetadata(cut, "image/heic"), cut);
  });
});
