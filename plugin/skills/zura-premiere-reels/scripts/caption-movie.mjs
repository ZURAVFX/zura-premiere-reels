import { openSync, closeSync, writeSync, fsyncSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

export function movieExpectations(project) {
  const { width, height, fps } = project.settings ?? {};
  if (![width, height].every(n => Number.isInteger(n) && n > 0 && n <= 65535) || !Number.isFinite(fps) || fps <= 0) throw new Error('Invalid caption resolution or FPS.');
  if (!Array.isArray(project.words) || !project.words.length || project.words.some(w => !Number.isFinite(w.start) || !Number.isFinite(w.end) || w.start < 0 || w.end <= w.start)) throw new Error('Invalid caption word timings.');
  if (project.tracks && JSON.stringify(project.tracks[project.activeLanguage ?? 'en']?.words ?? project.words) !== JSON.stringify(project.words)) throw new Error('The active caption track differs from top-level words. Resave a consistent project before rendering.');
  if (project.segmentations?.length) throw new Error('Object masks need a separate source-aware render; this batch does not load source footage.');
  const captionEnd = Math.max(...project.words.map(w => w.end));
  const savedDuration = project.sourceDuration;
  if (savedDuration !== undefined && savedDuration !== null && (!Number.isFinite(savedDuration) || savedDuration <= 0)) throw new Error('Invalid saved source duration.');
  const duration = savedDuration ?? captionEnd;
  if (captionEnd > duration + 1e-9) throw new Error('Captions extend beyond the saved source duration. Correct the project before rendering.');
  const frames = Math.max(1, Math.ceil(duration * fps - 1e-7));
  return { width, height, fps, frames, duration_seconds: frames / fps, source_duration_seconds: duration };
}

const rate = value => { const [n, d = 1] = String(value).split('/').map(Number); return n / d; };
export function validateMovieMetadata(info, expected) {
  const streams = info.streams ?? [];
  const videos = streams.filter(s => s.codec_type === 'video');
  const video = videos[0];
  if (videos.length !== 1 || streams.some(s => s.codec_type === 'audio')) throw new Error('Expected one caption video stream and no audio.');
  if (!String(info.format?.format_name).split(',').includes('mov') || video.codec_name !== 'qtrle' || video.codec_tag_string !== 'rle ' || !['argb', 'bgra'].includes(video.pix_fmt)) throw new Error('Expected a 32-bit ARGB QuickTime Animation MOV with transparency.');
  if (video.width !== expected.width || video.height !== expected.height) throw new Error('MOV dimensions do not match the caption preset.');
  if (![video.r_frame_rate, video.avg_frame_rate].every(value => Number.isFinite(rate(value))) || Math.abs(rate(video.r_frame_rate) - expected.fps) > 0.000001 || Math.abs(rate(video.avg_frame_rate) - expected.fps) > 0.000001) throw new Error('MOV frame rate does not match the caption preset.');
  if (Number(video.nb_frames) !== expected.frames || Number(video.nb_read_frames) !== expected.frames) throw new Error('MOV frame count does not match the complete caption timeline.');
  const duration = Number(video.duration ?? info.format?.duration);
  if (!Number.isFinite(duration) || Math.abs(duration - expected.duration_seconds) > 0.00001) throw new Error('MOV duration does not match its frame count and preset FPS.');
  if (!Number.isFinite(Number(video.start_time ?? 0)) || Math.abs(Number(video.start_time ?? 0)) > 0.000001) throw new Error('MOV must start at time zero.');
  return { codec: 'qtrle', pixel_format: video.pix_fmt, alpha: 'straight', frames: expected.frames, fps: expected.fps, width: video.width, height: video.height, duration_seconds: duration };
}

export function probeCaptionMovie(file, expected, command = process.env.FFPROBE || 'ffprobe') {
  const run = spawnSync(command, ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', file], { encoding: 'utf8', timeout: 900000, maxBuffer: 4 * 1024 * 1024, windowsHide: true });
  if (run.error || run.status !== 0 || run.stderr.trim()) throw new Error(`MOV verification failed: ${run.error?.message || run.stderr || `ffprobe exit ${run.status}`}`);
  return validateMovieMetadata(JSON.parse(run.stdout), expected);
}

// A narrowly scoped disk bridge for the app's FileSystemWritableFileStream API.
// Only the run-owned partial file can be written; the page cannot choose paths.
// The finished file is renamed by the caller only after independent validation.
export function movieDiskBridge(partialPath) {
  let file;
  let owned = false;
  let position = 0;
  let closed = false;
  return {
    get closed() { return closed; },
    async request({ operation, offset, base64 }) {
      if (operation === 'open') {
        if (owned || closed) throw new Error('A caption movie is already open.');
        file = openSync(partialPath, 'wx'); owned = true; return;
      }
      if (operation === 'abort') { this.discard(); return; }
      if (file === undefined) throw new Error('No caption movie is open.');
      if (operation === 'write') {
        if (!Number.isSafeInteger(offset) || offset < 0 || typeof base64 !== 'string' || base64.length > 32 * 1024 * 1024) throw new Error('Invalid caption movie write.');
        const data = Buffer.from(base64, 'base64');
        if (offset > position) throw new Error('Caption movie write would leave an unverified gap.');
        let written = 0;
        while (written < data.length) {
          const count = writeSync(file, data, written, data.length - written, offset + written);
          if (!count) throw new Error('Caption movie write made no progress.');
          written += count;
        }
        position = Math.max(position, offset + written); return;
      }
      if (operation === 'close') { fsyncSync(file); closeSync(file); file = undefined; closed = true; return; }
      throw new Error('Unsupported caption movie operation.');
    },
    discard() {
      if (file !== undefined) { closeSync(file); file = undefined; }
      if (owned) { try { unlinkSync(partialPath); } catch (error) { if (error.code !== 'ENOENT') throw error; } }
      owned = false;
    },
  };
}

export function installMoviePicker() {
  Object.defineProperty(window, 'showSaveFilePicker', { configurable: true, value: async () => ({
    async createWritable() {
      await window.__zuraMovieIO({ operation: 'open' });
      window.__zuraMovieState = 'writing';
      let position = 0;
      return {
        async write(value) {
          const data = value?.type === 'write' ? value.data : value;
          const offset = value?.type === 'write' ? value.position : position;
          if (!(data instanceof Uint8Array)) throw new Error('Expected caption movie bytes.');
          let binary = '';
          for (let at = 0; at < data.length; at += 32768) binary += String.fromCharCode(...data.subarray(at, at + 32768));
          await window.__zuraMovieIO({ operation: 'write', offset, base64: btoa(binary) });
          position = offset + data.length;
        },
        async close() { await window.__zuraMovieIO({ operation: 'close' }); window.__zuraMovieState = 'closed'; },
        async abort() { await window.__zuraMovieIO({ operation: 'abort' }); window.__zuraMovieState = 'aborted'; },
      };
    },
  }) });
}
