import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapCaptionWords, toSrt } from '../skills/zura-premiere-reels/scripts/final-caption-timing.mjs';
test('shared frame map removes the opening pause from later subtitles', () => {
  const words = mapCaptionWords([{text:'before',start:7,end:7.4},{text:'after',start:8,end:8.5}], [{startFrame:0,endFrame:447},{startFrame:468,endFrame:600}],60);
  assert.ok(Math.abs(words[1].start - 7.65) < 1e-9);
  assert.match(toSrt(words), /00:00:07,650 --> 00:00:08,150/);
});
test('rejects partial words and overlapping subtitles', () => {
  assert.throws(() => mapCaptionWords([{text:'completely',start:7.4,end:8}], [{startFrame:0,endFrame:447}],60), /cuts through word/);
  assert.throws(() => toSrt([{text:'a',start:0,end:1},{text:'b',start:0.5,end:2}]), /overlapping/);
});
