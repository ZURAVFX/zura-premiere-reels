// One retained-frame map for picture, dialogue and subtitle handoff.
export function mapCaptionWords(words, retained, fps) {
  if (!Number.isFinite(fps) || fps < 1 || fps > 240 || !Array.isArray(retained) || !retained.length) throw Error('Invalid frame map');
  let previous = 0, output = 0;
  const segments = retained.map(({ startFrame, endFrame }) => {
    if (!Number.isSafeInteger(startFrame) || !Number.isSafeInteger(endFrame) || startFrame < previous || endFrame <= startFrame) throw Error('Retained ranges must be ordered, non-overlapping integer frames');
    previous = endFrame;
    const segment = { start: startFrame / fps, end: endFrame / fps, offset: output / fps };
    output += endFrame - startFrame;
    return segment;
  });
  return words.flatMap(word => {
    if (typeof word.text !== 'string' || !word.text.trim() || !Number.isFinite(word.start) || !Number.isFinite(word.end) || word.start < 0 || word.end <= word.start) throw Error('Invalid word timing');
    const intersections = segments.filter(s => word.start < s.end && word.end > s.start);
    if (!intersections.length) return [];
    if (intersections.length !== 1 || word.start < intersections[0].start || word.end > intersections[0].end) throw Error(`Edit cuts through word: ${word.text}`);
    const s = intersections[0];
    return [{ ...word, start: word.start - s.start + s.offset, end: word.end - s.start + s.offset }];
  });
}

export function toSrt(words) {
  const stamp = seconds => {
    const ms = Math.round(seconds * 1000);
    return `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor(ms / 60000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
  };
  let end = 0;
  return words.map((word, index) => {
    if (!Number.isFinite(word.start) || !Number.isFinite(word.end) || word.start < end || Math.round(word.end * 1000) <= Math.round(word.start * 1000)) throw Error('Invalid or overlapping subtitle cue');
    end = word.end;
    return `${index + 1}\n${stamp(word.start)} --> ${stamp(word.end)}\n${String(word.text).replace(/[\r\n]+/g, ' ')}\n`;
  }).join('\n');
}
