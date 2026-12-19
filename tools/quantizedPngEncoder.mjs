/**
 * Deterministic 4-bit (16-colour) indexed PNG encoder in pure Node.js (`node:zlib`).
 *
 * Designed for 420 px wide resume page thumbnails (`RF-267`):
 * - Zero external dependencies (`pdftoppm` / ImageMagick not required).
 * - Preserves crisp anti-aliased greyscale text on `#ffffff` paper AND up to 4 chromatic
 *   accent shades (for future accent colours in `RF-275`).
 * - Emits only `IHDR`, `PLTE`, `IDAT`, and `IEND` chunks (no `tIME` or `tEXt`), with fixed
 *   zlib compression options, so identical RGBA inputs always produce byte-identical PNG files.
 */
import { deflateSync } from 'node:zlib';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffers) {
  let c = 0xffffffff;
  for (const buf of buffers) {
    for (let i = 0; i < buf.length; i += 1) {
      c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(typeAscii, dataBuffer) {
  const typeBuf = Buffer.from(typeAscii, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(dataBuffer.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32([typeBuf, dataBuffer]), 0);
  return Buffer.concat([lenBuf, typeBuf, dataBuffer, crcBuf]);
}

function buildUniformGreyPalette(levels) {
  const palette = [];
  for (let i = 0; i < levels; i += 1) {
    // Index 0 = pure white (255,255,255), last index = pure black (0,0,0)
    const v = Math.round(((levels - 1 - i) * 255) / (levels - 1));
    palette.push([v, v, v]);
  }
  return palette;
}

/**
 * Selects a deterministic 16-entry `[R, G, B]` palette for an RGBA buffer.
 * - If all pixels are near-achromatic (`max(R,G,B) - min(R,G,B) <= 8`), uses a 16-level
 *   greyscale ramp from `#ffffff` to `#000000`.
 * - If chromatic pixels exist (e.g., accent headings/rules), uses a 12-level greyscale ramp
 *   plus up to 4 deterministic chromatic centroids sorted by frequency then RGB bucket key.
 */
export function buildDeterministic16Palette(rgba, pixelCount) {
  const chromaticBuckets = new Map();

  for (let i = 0; i < pixelCount; i += 1) {
    const off = i * 4;
    const a = rgba[off + 3];
    const r = a === 255 ? rgba[off] : Math.round((rgba[off] * a + 255 * (255 - a)) / 255);
    const g = a === 255 ? rgba[off + 1] : Math.round((rgba[off + 1] * a + 255 * (255 - a)) / 255);
    const b = a === 255 ? rgba[off + 2] : Math.round((rgba[off + 2] * a + 255 * (255 - a)) / 255);

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    if (maxC - minC > 8) {
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      let entry = chromaticBuckets.get(key);
      if (!entry) {
        entry = { key, count: 0, sumR: 0, sumG: 0, sumB: 0 };
        chromaticBuckets.set(key, entry);
      }
      entry.count += 1;
      entry.sumR += r;
      entry.sumG += g;
      entry.sumB += b;
    }
  }

  if (chromaticBuckets.size === 0) {
    return buildUniformGreyPalette(16);
  }

  const sortedBuckets = [...chromaticBuckets.values()].sort((a, b) =>
    b.count !== a.count ? b.count - a.count : a.key - b.key,
  );
  const chromaticColors = sortedBuckets
    .slice(0, 4)
    .map((e) => [
      Math.round(e.sumR / e.count),
      Math.round(e.sumG / e.count),
      Math.round(e.sumB / e.count),
    ]);

  const greyCount = 16 - chromaticColors.length;
  return [...buildUniformGreyPalette(greyCount), ...chromaticColors];
}

function nearestPaletteIndex(r, g, b, palette) {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < palette.length; i += 1) {
    const p = palette[i];
    const dr = r - p[0];
    const dg = g - p[1];
    const db = b - p[2];
    const dist = dr * dr + dg * dg + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
      if (dist === 0) break;
    }
  }
  return bestIdx;
}

function pack4BitRows(width, height, indices) {
  const rowBytes = Math.ceil(width / 2);
  const rows = new Array(height);
  for (let y = 0; y < height; y += 1) {
    const row = Buffer.alloc(rowBytes);
    const rowOffset = y * width;
    for (let x = 0; x < width; x += 2) {
      const hi = indices[rowOffset + x] & 0x0f;
      const lo = x + 1 < width ? indices[rowOffset + x + 1] & 0x0f : 0;
      row[x >> 1] = (hi << 4) | lo;
    }
    rows[y] = row;
  }
  return { rowBytes, rows };
}

function buildFilteredStream(rows, rowBytes, mode) {
  const out = Buffer.alloc(rows.length * (1 + rowBytes));
  let prev = Buffer.alloc(rowBytes);
  let pos = 0;

  for (let y = 0; y < rows.length; y += 1) {
    const cur = rows[y];
    let filterType = mode;

    if (mode === 'adaptive') {
      // Compare None (0) vs Up (2) by sum of absolute signed bytes
      let sumNone = 0;
      let sumUp = 0;
      for (let i = 0; i < rowBytes; i += 1) {
        const vNone = cur[i];
        sumNone += vNone < 128 ? vNone : 256 - vNone;
        const vUp = (cur[i] - prev[i]) & 0xff;
        sumUp += vUp < 128 ? vUp : 256 - vUp;
      }
      filterType = sumUp <= sumNone ? 2 : 0;
    }

    out[pos] = filterType;
    pos += 1;
    if (filterType === 0) {
      cur.copy(out, pos);
    } else {
      for (let i = 0; i < rowBytes; i += 1) {
        out[pos + i] = (cur[i] - prev[i]) & 0xff;
      }
    }
    pos += rowBytes;
    prev = cur;
  }
  return out;
}

/**
 * Encodes an RGBA pixel buffer (`width * height * 4` bytes) into a deterministic
 * 4-bit indexed PNG `Buffer`.
 */
export function encodeQuantized4BitPng({ width, height, rgba }) {
  if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
    throw new Error(`Invalid PNG dimensions: ${width}x${height}`);
  }
  const pixelCount = width * height;
  if (!rgba || rgba.length !== pixelCount * 4) {
    throw new Error(`Expected RGBA length ${pixelCount * 4}, received ${rgba?.length ?? 0}`);
  }

  const palette = buildDeterministic16Palette(rgba, pixelCount);
  const indices = new Uint8Array(pixelCount);

  for (let i = 0; i < pixelCount; i += 1) {
    const off = i * 4;
    const a = rgba[off + 3];
    const r = a === 255 ? rgba[off] : Math.round((rgba[off] * a + 255 * (255 - a)) / 255);
    const g = a === 255 ? rgba[off + 1] : Math.round((rgba[off + 1] * a + 255 * (255 - a)) / 255);
    const b = a === 255 ? rgba[off + 2] : Math.round((rgba[off + 2] * a + 255 * (255 - a)) / 255);
    indices[i] = nearestPaletteIndex(r, g, b, palette);
  }

  const { rowBytes, rows } = pack4BitRows(width, height, indices);

  // Deterministically evaluate filter strategies and keep the smallest compressed IDAT payload
  const candidates = [0, 2, 'adaptive'].map((mode) =>
    deflateSync(buildFilteredStream(rows, rowBytes, mode), { level: 9, memLevel: 9 }),
  );
  candidates.sort((a, b) => a.length - b.length);
  const compressed = candidates[0];

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 4; // bitDepth = 4 (16 palette entries)
  ihdr[9] = 3; // colorType = 3 (indexed-colour)
  ihdr[10] = 0; // compression = deflate
  ihdr[11] = 0; // filter = standard adaptive
  ihdr[12] = 0; // interlace = none

  const plte = Buffer.alloc(palette.length * 3);
  for (let i = 0; i < palette.length; i += 1) {
    plte[i * 3] = palette[i][0];
    plte[i * 3 + 1] = palette[i][1];
    plte[i * 3 + 2] = palette[i][2];
  }

  return Buffer.concat([
    PNG_SIGNATURE,
    makeChunk('IHDR', ihdr),
    makeChunk('PLTE', plte),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}
