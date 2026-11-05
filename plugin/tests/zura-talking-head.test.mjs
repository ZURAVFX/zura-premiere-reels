import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planTalkingHead } from '../skills/zura-premiere-reels/scripts/zura-talking-head.mjs';
test('layout scales while retaining caption/head ordering and grade scope', () => {
  const p = planTalkingHead({ width: 2160, height: 3840, webcamNodeId: 'base', headNodeId: 'head', grade: { saturation: 120 } });
  assert.deepEqual(p.captions.visibleTextCentre, [1080, 2040]);
  assert.equal(p.webcam.x, 72);
  assert.ok(p.tracksBottomToTop.indexOf('masked-head') > p.tracksBottomToTop.indexOf('captions'));
  assert.deepEqual(p.gradeTargets, ['base', 'head']);
});
test('rejects unsafe layout, duplicated clip and invalid grade inputs', () => {
  const args = { webcamNodeId: 'base', headNodeId: 'head' };
  assert.throws(() => planTalkingHead({ ...args, width: 1920, height: 1080 }));
  assert.throws(() => planTalkingHead({ ...args, headNodeId: 'base' }));
  assert.throws(() => planTalkingHead({ ...args, grade: { saturation: NaN } }));
  assert.throws(() => planTalkingHead({ ...args, grade: { exposure: 100 } }));
});
