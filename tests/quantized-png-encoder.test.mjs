import assert from 'node:assert/strict';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import { encodeQuantized4BitPng } from '../tools/quantizedPngEncoder.mjs';

test('encodeQuantized4BitPng produces valid, byte-deterministic 4-bit indexed PNGs and preserves chromatic accents', () => {
  const width = 420;
  const height = 60;
  const rgba = new Uint8Array(width * height * 4);
  rgba.fill(255); // White paper background

  // Draw black/grey anti-aliased text rows and a navy accent rule
  for (let x = 20; x < 400; x += 1) {
    // Navy accent rule (#1b4965)
    const ruleIdx = (10 * width + x) * 4;
    rgba[ruleIdx] = 0x1b;
    rgba[ruleIdx + 1] = 0x49;
    rgba[ruleIdx + 2] = 0x65;
    rgba[ruleIdx + 3] = 255;

    // Dark text stroke + grey anti-aliased fringe
    if (x % 3 !== 0) {
      const textIdx = (24 * width + x) * 4;
      rgba[textIdx] = 20;
      rgba[textIdx + 1] = 20;
      rgba[textIdx + 2] = 20;
      const fringeIdx = (25 * width + x) * 4;
      rgba[fringeIdx] = 150;
      rgba[fringeIdx + 1] = 150;
      rgba[fringeIdx + 2] = 150;
    }
  }

  const first = encodeQuantized4BitPng({ width, height, rgba });
  const second = encodeQuantized4BitPng({ width, height, rgba: new Uint8Array(rgba) });

  // Byte-for-byte determinism
  assert.equal(Buffer.compare(first, second), 0);

  // PNG magic signature
  assert.deepEqual([...first.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  // Parse chunks: IHDR, PLTE, IDAT, IEND only
  const chunkTypes = [];
  let offset = 8;
  let plteData = null;
  let idatData = null;
  while (offset < first.length) {
    const len = first.readUInt32BE(offset);
    const type = first.subarray(offset + 4, offset + 8).toString('ascii');
    const data = first.subarray(offset + 8, offset + 8 + len);
    chunkTypes.push(type);
    if (type === 'IHDR') {
      assert.equal(data.readUInt32BE(0), width);
      assert.equal(data.readUInt32BE(4), height);
      assert.equal(data[8], 4); // 4-bit depth
      assert.equal(data[9], 3); // indexed-colour
    } else if (type === 'PLTE') {
      plteData = data;
    } else if (type === 'IDAT') {
      idatData = data;
    }
    offset += 12 + len;
  }

  assert.deepEqual(chunkTypes, ['IHDR', 'PLTE', 'IDAT', 'IEND']);
  assert.ok(plteData && plteData.length <= 48, 'PLTE must have at most 16 RGB entries');
  // Confirm navy accent was preserved in palette
  let foundNavy = false;
  for (let i = 0; i < plteData.length; i += 3) {
    if (plteData[i + 2] > plteData[i] + 30) foundNavy = true;
  }
  assert.equal(foundNavy, true, 'Expected chromatic navy accent entry in PLTE');

  // Decompress IDAT and check expected byte length: height * (1 + ceil(width / 2))
  const decompressed = inflateSync(idatData);
  assert.equal(decompressed.length, height * (1 + Math.ceil(width / 2)));
});

test('encodeQuantized4BitPng rejects invalid dimensions or mismatched buffer lengths', () => {
  assert.throws(() => encodeQuantized4BitPng({ width: 0, height: 10, rgba: new Uint8Array(0) }));
  assert.throws(() => encodeQuantized4BitPng({ width: 10, height: 10, rgba: new Uint8Array(10) }));
});
