import test from 'node:test';
import assert from 'node:assert/strict';
import { updatePlugin, verifyPluginFiles } from '../scripts/update-zura-premiere-reels.mjs';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const head = 'a'.repeat(40);
function fixture({ stale = false, denied = false, moves = false, installed = true, setupFails = false, legacy = false, removalFails = false } = {}) {
  const calls = []; let lists = 0; let heads = 0; let receipt;
  const env = { GIT_LFS_SKIP_SMUDGE: 'previous', PATH: 'existing' };
  const run = (command, args, options = {}) => {
    calls.push({ command, args, options });
    if (command === 'git' && args[0] === 'ls-remote') { if (denied) throw Error('network unavailable'); return `${moves && heads++ ? 'b'.repeat(40) : head}\trefs/heads/main`; }
    if (args.join(' ') === 'plugin marketplace list --json') return JSON.stringify({ marketplaces: installed ? [{ name: 'zura-vfx-reels' }] : [] });
    if (args.join(' ') === 'plugin list --json') return JSON.stringify({ installed: [
      { pluginId: 'another@marketplace', enabled: true },
      ...(legacy ? [{ pluginId: 'zura-premiere-reels@oa-motion-software', enabled: true }] : []),
      ...(installed || lists ? [{ pluginId: 'zura-premiere-reels@zura-vfx-reels', version: '1.10.2', enabled: true, source: { path: lists ? '/current source' : '/old source' } }] : []),
    ] }) + (lists++ >= 0 ? '' : '');
    if (args.includes('rev-parse')) return stale ? 'c'.repeat(40) : head;
    if (removalFails && args.join(' ') === 'plugin remove zura-premiere-reels@oa-motion-software') throw Error('legacy removal failed');
    return '';
  };
  const install = async ({ root, plugin }) => {
    assert.equal(root, '/current source'); assert.equal(plugin.version, '1.10.2');
    calls.push({ command: 'setup', args: [root] });
    if (setupFails) throw Error('setup failed');
    return { mcpVersion: '1.28.0', mcpCommit: 'd'.repeat(40) };
  };
  return { calls, env, options: { run, env, install, record: async (_, value) => { receipt = value; } }, getReceipt: () => receipt };
}

test('refreshes same-version public plugin completely using the new source and restores LFS scope', async () => {
  const f = fixture(); await updatePlugin(f.options);
  assert.deepEqual(f.calls.filter(c => c.args[0] === 'plugin' && c.args[1] === 'remove').map(c => c.args), [['plugin', 'remove', 'zura-premiere-reels@zura-vfx-reels']]);
  assert.ok(f.calls.some(c => c.args.join(' ') === 'plugin add zura-premiere-reels --marketplace zura-vfx-reels'));
  for (const c of f.calls.filter(c => c.options?.env)) assert.equal(c.options.env.GIT_LFS_SKIP_SMUDGE, c.args[1] === 'marketplace' && c.args[2] === 'upgrade' ? '1' : 'previous');
  assert.equal(f.env.GIT_LFS_SKIP_SMUDGE, 'previous');
  assert.equal(f.getReceipt().sourceCommit, head);
  assert.equal(f.getReceipt().mcpVersion, '1.28.0');
  assert.equal(f.calls.some(c => c.command === 'gh'), false, 'public updates must work without GitHub CLI or sign-in');
});
test('adds missing marketplace with both sparse paths and does not remove another plugin', async () => {
  const f = fixture({ installed: false }); await updatePlugin(f.options);
  assert.ok(f.calls.some(c => c.args.includes('--sparse') && c.args.includes('plugin')));
  assert.equal(f.calls.some(c => c.args[1] === 'remove'), false);
});
test('unreachable public repository stops before installation changes', async () => {
  const f = fixture({ denied: true }); await assert.rejects(updatePlugin(f.options), /Cannot verify the latest public/);
  assert.equal(f.calls.some(c => c.args[0] === 'plugin'), false);
});
test('stale checkout is never installed or reported latest', async () => {
  const f = fixture({ stale: true }); await assert.rejects(updatePlugin(f.options), /not the latest verified public commit/);
  assert.equal(f.calls.some(c => c.command === 'setup'), false); assert.equal(f.getReceipt(), undefined);
});
test('a release arriving during setup prevents a latest-success receipt', async () => {
  const f = fixture({ moves: true }); await assert.rejects(updatePlugin(f.options), /changed during setup/); assert.equal(f.getReceipt(), undefined);
});
test('failed current setup prevents a success receipt', async () => {
  const f = fixture({ setupFails: true }); await assert.rejects(updatePlugin(f.options), /setup failed/); assert.equal(f.getReceipt(), undefined);
});
test('retires only the known legacy Reels plugin after public setup is verified', async () => {
  const f = fixture({ legacy: true, installed: false }); await updatePlugin(f.options);
  const removal = f.calls.findIndex(c => c.args.join(' ') === 'plugin remove zura-premiere-reels@oa-motion-software');
  assert.ok(removal > f.calls.findIndex(c => c.command === 'setup'));
  assert.deepEqual(f.calls.filter(c => c.args[1] === 'remove').map(c => c.args), [['plugin', 'remove', 'zura-premiere-reels@oa-motion-software']]);
  assert.ok(f.getReceipt());
});
test('keeps the legacy plugin on failed setup or a changing public release', async () => {
  for (const failure of [{ setupFails: true }, { moves: true }, { stale: true }]) {
    const f = fixture({ legacy: true, ...failure });
    await assert.rejects(updatePlugin(f.options));
    assert.equal(f.calls.some(c => c.args.join(' ') === 'plugin remove zura-premiere-reels@oa-motion-software'), false);
    assert.equal(f.getReceipt(), undefined);
  }
});
test('failed legacy removal prevents a complete-success receipt', async () => {
  const f = fixture({ legacy: true, removalFails: true });
  await assert.rejects(updatePlugin(f.options), /legacy removal failed/);
  assert.equal(f.getReceipt(), undefined);
});
test('same manifest version cannot hide stale private skill or template content', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'zura-update-cache-'));
  const source = join(folder, 'source'); const cache = join(folder, 'cache');
  try {
    for (const directory of [source, cache]) {
      await mkdir(directory);
      await writeFile(join(directory, 'plugin.json'), '{"version":"1.10.2"}');
      await writeFile(join(directory, 'skill.md'), 'current private instructions');
    }
    await verifyPluginFiles(source, cache, ['plugin.json', 'skill.md']);
    await writeFile(join(cache, 'skill.md'), 'old instructions with the same version');
    await assert.rejects(verifyPluginFiles(source, cache, ['plugin.json', 'skill.md']), /cache is stale: skill.md/);
    await assert.rejects(verifyPluginFiles(source, cache, []), /No tracked/);
  } finally { await rm(folder, { recursive: true, force: true }); }
});
