import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { movieExpectations, validateMovieMetadata, movieDiskBridge, probeCaptionMovie } from '../skills/zura-premiere-reels/scripts/caption-movie.mjs';
import { spawnSync } from 'node:child_process';

const project = { settings: { width: 108, height: 192, fps: 24 }, sourceDuration: 3, words: [{ text: 'hello', start: 0.5, end: 2 }] };
test('full reel duration retains trailing silence and rounds fractional frames', () => {
  assert.equal(movieExpectations(project).frames, 72);
  assert.equal(movieExpectations({ ...project, sourceDuration: 3.01 }).frames, 73);
  assert.equal(movieExpectations({ ...project, sourceDuration: undefined }).frames, 48);
  assert.throws(() => movieExpectations({ ...project, sourceDuration: 1 }), /beyond/);
  assert.throws(() => movieExpectations({ ...project, segmentations: [{}] }), /masks/);
  assert.throws(() => movieExpectations({ ...project, tracks: { en: { words: [] } } }), /active caption track/);
});

test('disk bridge streams and patches headers and never replaces an existing file', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'zura-movie-'));
  try {
    const path = join(dir, 'captions.mov.partial');
    const bridge = movieDiskBridge(path);
    await bridge.request({ operation: 'open' });
    await bridge.request({ operation: 'write', offset: 0, base64: Buffer.from('0000data').toString('base64') });
    await bridge.request({ operation: 'write', offset: 0, base64: Buffer.from('size').toString('base64') });
    await assert.rejects(bridge.request({ operation: 'write', offset: 20, base64: 'YQ==' }), /gap/);
    await bridge.request({ operation: 'close' });
    assert.equal(bridge.closed, true);
    assert.equal(readFileSync(path, 'utf8'), 'sizedata');
    bridge.discard();
    assert.equal(existsSync(path), false);
    writeFileSync(path, 'existing media');
    const other = movieDiskBridge(path);
    await assert.rejects(other.request({ operation: 'open' }), /EEXIST/);
    other.discard();
    assert.equal(readFileSync(path, 'utf8'), 'existing media');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('independent decoder accepts real alpha MOV and rejects timing or codec mismatches', () => {
  const dir = mkdtempSync(join(tmpdir(), 'zura-movie-probe-'));
  try {
    const path = join(dir, 'alpha.mov');
    const result = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=black@0:s=108x192:r=24,format=argb', '-t', '3', '-c:v', 'qtrle', path], { encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 0, result.error?.message || result.stderr);
    const expected = movieExpectations(project);
    assert.equal(probeCaptionMovie(path, expected).frames, 72);
    assert.throws(() => probeCaptionMovie(path, { ...expected, fps: 25 }), /frame rate/);
    assert.throws(() => probeCaptionMovie(path, { ...expected, frames: 71 }), /frame count/);
    const info = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', path], { encoding: 'utf8' }).stdout);
    info.streams[0].avg_frame_rate = '0/0';
    assert.throws(() => validateMovieMetadata(info, expected), /frame rate/);
    info.streams[0].pix_fmt = 'rgb24';
    assert.throws(() => validateMovieMetadata(info, expected), /transparency/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
