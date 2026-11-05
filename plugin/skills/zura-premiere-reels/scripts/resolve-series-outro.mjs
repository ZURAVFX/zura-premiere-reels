#!/usr/bin/env node
import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import { resolve, relative, isAbsolute, join, extname } from 'node:path';

const args = process.argv.slice(2);
function option(name) {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error(`Missing value for ${name}`);
  return args[i + 1];
}
const normalise = value => String(value).toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^the/, '');
const emit = value => console.log(JSON.stringify(value, null, 2));
async function inside(root, path) {
  const actual = await realpath(path);
  const rel = relative(root, actual);
  if (rel === '..' || rel.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`) || isAbsolute(rel)) throw new Error('Template media must stay inside Templates_For_Automation');
  return actual;
}
try {
  if (normalise(option('--series') || '') === 'nooutro') { emit({ status: 'disabled' }); process.exit(0); }
  const configured = option('--templates-root') || process.env.ZURA_V4V_TEMPLATES_ROOT;
  const rootPath = configured;
  if (!rootPath) {
    emit({ status: 'needs_templates_root', message: 'Provide the locally mounted Templates_For_Automation folder with --templates-root or ZURA_V4V_TEMPLATES_ROOT.' });
    process.exitCode = 2;
  } else {
    const root = await realpath(resolve(rootPath));
    const folders = (await readdir(root, { withFileTypes: true })).filter(e => e.isDirectory() && !e.name.startsWith('.')).sort((a,b) => a.name.localeCompare(b.name));
    const entries = [];
    for (const folder of folders) {
      const directory = await inside(root, join(root, folder.name));
      let manifest;
      try {
        const path = await inside(root, join(directory, 'outro.json'));
        if ((await stat(path)).size > 16384) throw new Error('outro.json exceeds 16 KB');
        manifest = JSON.parse(await readFile(path, 'utf8'));
        if (!manifest || typeof manifest.overlay !== 'string' || !Array.isArray(manifest.aliases ?? [])) throw new Error('Invalid outro manifest');
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
      const known = normalise(folder.name) === 'ditpit';
      const overlay = manifest?.overlay || (known ? 'ENDING OVERLAY WITH SOUND.mov' : null);
      const entry = { series: folder.name, aliases: known ? ['DIT PIT','THE DIT PIT'] : [], status: 'needs_asset_choice' };
      entry.aliases.push(...(manifest?.aliases ?? []).filter(a => typeof a === 'string'));
      if (overlay) {
        if (isAbsolute(overlay)) throw new Error('outro.json overlay must be relative');
        entry.overlay_path = await inside(root, resolve(directory, overlay));
        if (!(await stat(entry.overlay_path)).isFile()) throw new Error('Overlay is not a file');
        entry.status = 'ready';
      } else {
        entry.candidates = (await readdir(directory, { withFileTypes: true })).filter(e => e.isFile() && /\.(mov|mp4|mxf|webm)$/i.test(extname(e.name))).map(e => e.name);
      }
      entries.push(entry);
    }
    const series = option('--series');
    if (!series || args.includes('--list')) emit({ status: 'catalogue', templates_root: root, series: entries, choices: [...entries.map(e => e.series), 'No outro'] });
    else if (normalise(series) === 'nooutro') emit({ status: 'disabled' });
    else {
      const matches = entries.filter(e => [e.series,...e.aliases].some(a => normalise(a) === normalise(series)));
      emit(matches.length === 1 ? { ...matches[0], blur: { effect: 'Gaussian Blur (Legacy)', from: 0, to: 80, ramp_seconds: 1, placement: 'below_overlay' } } : { status: 'needs_series_choice', choices: [...entries.map(e => e.series), 'No outro'] });
    }
  }
} catch (error) {
  emit({ status: 'unavailable', error: error.message, message: 'Confirm the local Templates_For_Automation folder and approved series asset. Do not substitute another outro.' });
  process.exitCode = 2;
}
