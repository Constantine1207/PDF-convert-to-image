import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePages, encode } from '../web/image.mjs';
test('page ranges merge overlaps, normalize punctuation and preserve document order', () => {
  assert.deepEqual(parsePages('5，1-3, 2–4', 6), [1,2,3,4,5]);
  for (const bad of ['', '3-1', '0', '8', '2,a', '1.5', '5-']) assert.throws(() => parsePages(bad, 6));
});
test('BMP stores padded, bottom-up BGR rows and physical resolution', async () => {
  const canvas = { width: 1, height: 2, getContext: () => ({getImageData: () => ({data: [255,0,0,255, 0,0,255,255]})}) };
  const bytes = new Uint8Array(await (await encode(canvas, 'bmp', 300, 1)).arrayBuffer());
  assert.deepEqual([...bytes.slice(54)], [255,0,0,0, 0,0,255,0]);
  assert.equal(new DataView(bytes.buffer).getUint32(38, true), 11811);
});
