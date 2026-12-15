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

import { outputPlan } from '../web/resolution.mjs';

test('custom DPI and presets use the intended size where possible', () => {
  for (const dpi of [1, 72, 96, 120, 150, 300, 600, 2400]) {
    const plan = outputPlan(72, 144, dpi);
    assert.deepEqual([plan.dpi, plan.width, plan.height], [dpi, dpi, 2 * dpi]);
  }
  assert.equal(outputPlan(420, 297, 600).width, 3500);
});

test('oversized, rotated and very long pages fit both pixel limits', () => {
  for (const [w,h] of [[7200,7200],[14400,900],[900,14400],[12000,11500],[14400,14400],[7200000,9000000]]) {
    const plan = outputPlan(w, h, 150);
    assert.ok(plan.dpi > 0 && plan.dpi < 150);
    assert.ok(plan.width * plan.height <= 64000000);
    assert.ok(Math.max(plan.width, plan.height) <= 16384);
    if (plan.dpi >= 1) {
      const next = (plan.dpi + 1) / 72;
      assert.ok(Math.ceil(w * next) * Math.ceil(h * next) > 64000000 || Math.max(w,h) * next > 16384);
    }
  }
  assert.equal(outputPlan(7200,7200,150).dpi,80);
  assert.equal(outputPlan(14400,900,150).dpi,81);
  assert.equal(outputPlan(14400,900,72).dpi,72);
  for (const bad of [0, -1, Infinity, NaN]) assert.throws(() => outputPlan(500, 700, bad));
});
