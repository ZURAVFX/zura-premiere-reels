import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

// Pure planning: no Adobe mutations or invented mask creation APIs.
export function planTalkingHead({ width = 1080, height = 1920, webcamNodeId, headNodeId, grade = {} } = {}) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 180 || height < 320 || width > 8192 || height > 8192 || Math.abs(width / height - 9 / 16) > 0.001) throw Error('Use a bounded 9:16 canvas');
  if (!webcamNodeId || !headNodeId || webcamNodeId === headNodeId) throw Error('Supply distinct webcam and masked-head clip IDs');
  const limits = { exposure: [-4, 4], contrast: [-100, 100], highlights: [-100, 100], shadows: [-100, 100], whites: [-100, 100], blacks: [-100, 100], temperature: [-100, 100], tint: [-100, 100], saturation: [0, 200] };
  for (const [key, value] of Object.entries(grade)) {
    if (!limits[key] || !Number.isFinite(value) || value < limits[key][0] || value > limits[key][1]) throw Error(`Invalid grade control: ${key}`);
  }
  const sx = width / 1080, sy = height / 1920;
  return {
    style: 'zura-talking-head', version: 1, planningOnly: true,
    canvas: { width, height },
    screen: { x: 8 * sx, y: 5 * sy, width: 1064 * sx, height: 925 * sy },
    webcam: { x: 36 * sx, y: 1215 * sy, width: 1008 * sx, height: 705 * sy, cornerRadius: 110 * sx },
    captions: { preset: 'OE', visibleTextCentre: [540 * sx, 1020 * sy], behindHead: true },
    tracksBottomToTop: ['screen', 'webcam', 'rounded-frame', 'captions', 'masked-head'],
    gradeTargets: [webcamNodeId, headNodeId], grade,
    prerequisites: ['Resolve exact OE preset', 'Verify both webcam layers share source range and Motion', 'Provide a tracked mask; presence detection cannot create one'],
    verification: ['Read back both grades', 'Render layout pilot', 'Review caption occlusion', 'Review action transitions and whole-word cut boundaries', 'Verify final dialogue and picture endpoints'],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) throw Error('Usage: node zura-talking-head.mjs input.json output.json');
  const plan = planTalkingHead(JSON.parse(fs.readFileSync(input, 'utf8')));
  fs.writeFileSync(output, JSON.stringify(plan, null, 2) + '\n', { flag: 'wx' });
}
