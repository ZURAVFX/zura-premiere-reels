import { spawnSync } from 'node:child_process';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';

const repository = 'ZURAVFX/zura-premiere-reels';
const pluginId = 'zura-premiere-reels@zura-vfx-reels';

// Keep arguments literal on Windows, including paths with spaces and apostrophes.
export function commandRunner(command, args, { capture = false, env = process.env } = {}) {
  if (process.platform === 'win32' && command === 'codex') {
    const script = `$ErrorActionPreference='Stop'; $cli=Get-Command codex.cmd -ErrorAction SilentlyContinue; if(-not $cli){$cli=Get-Command codex -ErrorAction Stop}; & $cli.Source @(${args.map(a => `'${a.replace(/'/g, "''")}'`).join(',')}); exit $LASTEXITCODE`;
    command = 'powershell.exe';
    args = ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')];
  }
  const result = spawnSync(command, args, { env, windowsHide: true, ...(capture ? { encoding: 'utf8', timeout: 60000 } : { stdio: 'inherit' }) });
  if (result.error || result.status !== 0) throw new Error(`${command} failed: ${result.error?.message || `exit ${result.status}`}. No automatic retry was performed.`);
  return result.stdout?.trim() || '';
}

export async function updatePlugin({ run = commandRunner, env = process.env, codexHome = env.CODEX_HOME || join(homedir(), '.codex'), install = installAndVerify, record = recordReceipt } = {}) {
  const call = (command, args, capture = false, childEnv = env) => run(command, args, { capture, env: childEnv });
  const json = args => JSON.parse(call('codex', args, true));
  try { call('codex', ['login', 'status'], true); }
  catch { console.log('Approve Codex device sign-in; setup resumes here.'); call('codex', ['login', '--device-auth']); }
  const remoteHead = () => {
    let output;
    try { output = call('git', ['ls-remote', `https://github.com/${repository}.git`, 'refs/heads/main'], true); }
    catch { throw new Error('Cannot verify the latest public Zura release. Check connectivity; GitHub sign-in is not required.'); }
    const match = output.trim().match(/^([a-f0-9]{40})\s+refs\/heads\/main$/);
    if (!match) throw new Error('GitHub did not return a full public source commit.');
    return match[1];
  };
  const expectedCommit = remoteHead();
  const marketplaces = json(['plugin', 'marketplace', 'list', '--json']);
  const refresh = marketplaces.marketplaces?.some(m => m.name === 'zura-vfx-reels')
    ? ['plugin', 'marketplace', 'upgrade', 'zura-vfx-reels']
    : ['plugin', 'marketplace', 'add', repository, '--ref', 'main', '--sparse', '.agents/plugins', '--sparse', 'plugin'];
  console.log('Refreshing the complete public Zura plugin, including same-version file changes...');
  call('codex', refresh, false, { ...env, GIT_LFS_SKIP_SMUDGE: '1' });
  const before = json(['plugin', 'list', '--json']);
  if (before.installed?.some(p => p.pluginId === pluginId)) call('codex', ['plugin', 'remove', pluginId]);
  call('codex', ['plugin', 'add', 'zura-premiere-reels', '--marketplace', 'zura-vfx-reels']);
  const current = json(['plugin', 'list', '--json']).installed?.filter(p => p.pluginId === pluginId && p.enabled) || [];
  if (current.length !== 1 || !current[0].source?.path) throw new Error('Expected exactly one enabled public Zura Premiere Reels plugin.');
  const plugin = current[0];
  const root = plugin.source.path;
  const actualCommit = call('git', ['-C', root, 'rev-parse', 'HEAD'], true);
  if (actualCommit !== expectedCommit) throw new Error('The refreshed marketplace is not the latest verified public commit. Setup was not run; inspect the checkout before retrying.');
  if (call('git', ['-C', root, 'status', '--porcelain', '--', '.'], true)) throw new Error('The current plugin source has local modifications. Preserve and inspect them before updating.');
  const verified = await install({ plugin, root, codexHome, run });
  if (remoteHead() !== actualCommit) throw new Error('Public main changed during setup. The installed build is verified, but is no longer latest; rerun the update once.');
  if (before.installed?.some(p => p.pluginId === 'zura-premiere-reels@oa-motion-software')) {
    call('codex', ['plugin', 'remove', 'zura-premiere-reels@oa-motion-software']);
    console.log('Removed the retired OA Reels plugin after verifying the public replacement. Other OA plugins and marketplaces were preserved.');
  }
  const receipt = { checkedAt: new Date().toISOString(), repository, sourceCommit: actualCommit, pluginVersion: plugin.version, ...verified };
  await record(codexHome, receipt);
  console.log(JSON.stringify(receipt, null, 2));
  console.log('Complete public plugin and bundled MCP update verified. No apps restarted. Open a new Codex chat; restart Premiere if it was open during setup.');
  return receipt;
}

async function installAndVerify({ plugin, root, codexHome, run }) {
  const manifest = JSON.parse(await readFile(join(root, '.codex-plugin', 'plugin.json'), 'utf8'));
  if (manifest.name !== 'zura-premiere-reels' || manifest.version !== plugin.version) throw new Error('Installed plugin version differs from its current source.');
  // Compare every tracked public plugin file, not just the manifest or MCP ZIP.
  const files = run('git', ['-C', root, 'ls-files', '-z', '--', '.'], { capture: true }).split('\0').filter(Boolean);
  const cache = join(codexHome, 'plugins', 'cache', 'zura-vfx-reels', 'zura-premiere-reels', plugin.version);
  await verifyPluginFiles(root, cache, files);
  const setup = await import(pathToFileURL(join(root, 'scripts', 'setup-zura-premiere-reels.mjs')).href);
  const { manifest: bundle, hash } = await setup.verifyBundle(root);
  await setup.setupPlugin({ pluginRoot: root });
  const { readInstalledRuntime } = await import(pathToFileURL(join(root, 'scripts', 'configure-plugin-mcp.mjs')).href);
  const runtime = await readInstalledRuntime();
  const sourceRoot = dirname(dirname(runtime.entrypoint));
  const pkg = JSON.parse(await readFile(join(sourceRoot, 'package.json'), 'utf8'));
  if (pkg.name !== 'zura-premiere-mcp' || pkg.version !== bundle.source_package_version || !sourceRoot.endsWith(`plugin-source-${hash.slice(0, 16)}`)) throw new Error('The installed MCP is not the public release’s pinned bundled source.');
  run(process.execPath, [join(root, 'tests', 'verify-installed-runtime.mjs')]);
  return { mcpVersion: pkg.version, mcpCommit: bundle.source_commit, bundleSha256: hash, verifiedPluginFiles: files.length, node: runtime.node, server: runtime.entrypoint };
}

export async function verifyPluginFiles(root, cache, files) {
  if (!files.length) throw new Error('No tracked public plugin files were found.');
  for (const file of files) {
    const [source, cached] = await Promise.all([readFile(join(root, file)), readFile(join(cache, file))]);
    if (!source.equals(cached)) throw new Error(`Plugin cache is stale: ${file}. Setup was not run.`);
  }
}

async function recordReceipt(codexHome, receipt) {
  const directory = join(codexHome, 'zura');
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, 'premiere-reels-update.json'), JSON.stringify(receipt, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  updatePlugin().catch(error => { console.error(error.message); process.exitCode = 1; });
}
