import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { verifyBundle, setupPlugin } from "../scripts/setup-zura-premiere-reels.mjs";
import { configurePluginMcp, readInstalledRuntime } from "../scripts/configure-plugin-mcp.mjs";
import { bootstrapMac } from "../scripts/bootstrap-zura-premiere-reels.mjs";

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "Zura Editor's Mac "));
  t.after(() => rm(root, { recursive: true, force: true }));
  const plugin = join(root, "Plugin with spaces");
  await mkdir(join(plugin, "assets"), { recursive: true });
  await mkdir(join(plugin, ".codex-plugin"));
  await writeFile(join(plugin, ".codex-plugin", "plugin.json"), JSON.stringify({ name: "zura-premiere-reels" }));
  const bytes = Buffer.from("fixture ZIP bytes; native extraction is separately tested in macOS CI");
  const hash = createHash("sha256").update(bytes).digest("hex");
  const manifest = { source_repository: "https://github.com/ZURAVFX/zura-premiere-mcp", source_commit: "a".repeat(40), source_package_version: "1.23.0", bundled_source_sha256: hash, bundled_source_bytes: bytes.length };
  await writeFile(join(plugin, "assets", "zura-premiere-mcp-source.zip"), bytes);
  await writeFile(join(plugin, "assets", "zura-premiere-mcp-source.manifest.json"), JSON.stringify(manifest));
  const source = join(root, "Library", "Application Support", "Adobe", "ZuraPremiereReelsMCP", `plugin-source-${hash.slice(0, 16)}`);
  const runtime = { node: process.execPath, entrypoint: join(source, "dist", "http-server.js"), launcherDirectory: join(root, "mcp") };
  const install = async () => {
    await mkdir(runtime.launcherDirectory);
    await mkdir(join(source, "scripts"), { recursive: true });
    await mkdir(join(source, "dist"), { recursive: true });
    await writeFile(join(source, "package.json"), JSON.stringify({ name: "zura-premiere-mcp", version: "1.23.0" }));
    await writeFile(join(source, "scripts", "install-zura-premiere-mcp.sh"), "fixture");
    await writeFile(runtime.entrypoint, "fixture");
    await writeFile(join(runtime.launcherDirectory, "local-mcp.json"), JSON.stringify({ ...runtime, port: 32752, env: { PREMIERE_MCP_TOOL_PACKS: "reels" } }));
  };
  return { root, plugin, source, manifest, install, runtime };
}

test("validates bundle repository, SHA, size and commit before extraction", async t => {
  const f = await fixture(t);
  assert.equal((await verifyBundle(f.plugin)).manifest.source_commit, "a".repeat(40));
  await writeFile(join(f.plugin, "assets", "zura-premiere-mcp-source.zip"), "changed");
  await assert.rejects(verifyBundle(f.plugin), /SHA-256/);
  await assert.rejects(setupPlugin({ platform: "darwin", pluginRoot: f.plugin, home: f.root, run: () => assert.fail("must not extract") }), /SHA-256/);
});

test("Mac setup reuses extracted source and passes quoted paths without shell interpolation", async t => {
  const f = await fixture(t);
  await f.install();
  const calls = [];
  const configurations = [];
  await setupPlugin({ platform: "darwin", pluginRoot: f.plugin, home: f.root, run: (...args) => { calls.push(args); return { status: 0 }; }, readRuntime: async () => f.runtime, configure: async value => configurations.push(value) });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "/bin/bash");
  assert.deepEqual(calls[0][1], [join(f.source, "scripts", "install-zura-premiere-mcp.sh"), "--plugin-managed"]);
  assert.equal(calls[0][2].env.HOME, f.root);
  assert.deepEqual(configurations[0], { pluginRoot: f.plugin, runtime: f.runtime });
});

test("a failed native extraction or installer never configures success", async t => {
  const f = await fixture(t);
  await assert.rejects(setupPlugin({ platform: "darwin", pluginRoot: f.plugin, home: f.root, run: command => { assert.equal(command, "/usr/bin/ditto"); return { status: 9 }; }, configure: () => assert.fail("must not configure") }), /exit 9/);
  await f.install();
  await assert.rejects(setupPlugin({ platform: "darwin", pluginRoot: f.plugin, home: f.root, run: () => ({ status: 7 }), configure: () => assert.fail("must not configure") }), /exit 7/);
});

test("Windows dispatch remains native PowerShell and other platforms fail clearly", async t => {
  const f = await fixture(t);
  let call;
  await setupPlugin({ platform: "win32", pluginRoot: f.plugin, run: (...args) => { call = args; return { status: 0 }; } });
  assert.equal(call[0], "powershell.exe");
  assert.equal(call[1].at(-1), join(f.plugin, "scripts", "setup-zura-premiere-reels.ps1"));
  await assert.rejects(setupPlugin({ platform: "linux", run: () => assert.fail("must not run") }), /Windows and macOS only/);
});

function mcpFixture({ legacy = false, failed = false } = {}) {
  const calls = [];
  const run = (command, args, options) => {
    calls.push({ command, args, options });
    const transport = legacy
      ? { type: "stdio", command: "node" }
      : { type: "streamable_http", url: "http://127.0.0.1:32752/mcp", http_headers_helper: "private header helper" };
    return { status: failed ? 1 : 0, stdout: JSON.stringify([{ name: "zura-premiere-mcp", enabled: true, transport }]) };
  };
  return { calls, run };
}

test("verifies the shared endpoint without a second registration", async t => {
  const f = await fixture(t);
  await f.install();
  const mcp = mcpFixture();
  const codexHome = join(f.root, "isolated Codex");
  for (let attempt = 0; attempt < 2; attempt++) {
    assert.deepEqual(await configurePluginMcp({ pluginRoot: f.plugin, runtime: f.runtime, codexHome, run: mcp.run }), f.runtime);
  }
  assert.equal(mcp.calls.length, 2);
  assert.ok(mcp.calls.every(call => call.options.env.CODEX_HOME === codexHome));
  assert.ok(mcp.calls.every(call => call.options.encoding === "utf8"));
});

test("rejects an old stdio registration or a CLI failure", async t => {
  const f = await fixture(t);
  await f.install();
  await assert.rejects(configurePluginMcp({ pluginRoot: f.plugin, runtime: f.runtime, codexHome: f.root, run: mcpFixture({ failed: true }).run }), /failed/);
  await assert.rejects(configurePluginMcp({ pluginRoot: f.plugin, runtime: f.runtime, codexHome: f.root, run: mcpFixture({ legacy: true }).run }), /Setup is not complete/);
});

test("reads the macOS runtime independently of Windows environment variables", async t => {
  const f = await fixture(t);
  const directory = join(f.root, "Library", "Application Support", "Adobe", "ZuraPremiereMCP");
  await mkdir(directory, { recursive: true });
  const { launcherDirectory, ...runtime } = f.runtime;
  await writeFile(join(directory, "runtime.json"), JSON.stringify(runtime));
  assert.deepEqual(await readInstalledRuntime("darwin", f.root, undefined), { ...runtime, launcherDirectory: join(directory, "mcp") });
});

function bootstrapFixture({ signedOut = false, denied = false, unsupported = false, configured = true, installed = true, legacy = false, setupFails = false } = {}) {
  const calls = [];
  let supportChecks = 0;
  const run = (command, args, options) => {
    calls.push({ command, args, options });
    if (signedOut && (args.join(" ") === "login status" || args.join(" ") === "auth status --hostname github.com")) return { status: 1 };
    if (command === "git" && args[0] === "ls-remote") return denied ? { status: 1 } : { status: 0, stdout: "a".repeat(40) + "\trefs/heads/main\n" };
    if (command === "codex" && args.join(" ") === "plugin marketplace list --json") {
      if (unsupported && supportChecks++ === 0) return { status: 2 };
      return { status: 0, stdout: JSON.stringify({ marketplaces: configured ? [{ name: "zura-vfx-reels" }] : [] }) };
    }
    if (command === "codex" && args.join(" ") === "plugin list --json") return { status: 0, stdout: JSON.stringify({ installed: [
      ...(installed ? [{ pluginId: "zura-premiere-reels@zura-vfx-reels", enabled: true, source: { path: "/Users/Editor Mac/Plugin" } }, { pluginId: "other@another", enabled: true }] : []),
      ...(legacy ? [{ pluginId: "zura-premiere-reels@oa-motion-software", enabled: true }] : []),
    ] }) };
    if (command === "/bin/bash" && setupFails) return { status: 1 };
    if (args[0] === "add" || args.join(" ").startsWith("plugin add")) installed = true;
    return { status: 0, stdout: "{}" };
  };
  return { run, calls };
}

test("Mac bootstrap reuses sign-ins, skips unrelated LFS and changes only the target plugin", () => {
  const f = bootstrapFixture();
  const prior = process.env.GIT_LFS_SKIP_SMUDGE;
  bootstrapMac({ platform: "darwin", run: f.run });
  assert.equal(process.env.GIT_LFS_SKIP_SMUDGE, prior);
  assert.equal(f.calls.some(call => call.args.includes("--device-auth") || call.args.includes("--web")), false);
  assert.deepEqual(f.calls.find(call => call.args[1] === "remove").args, ["plugin", "remove", "zura-premiere-reels@zura-vfx-reels"]);
  assert.equal(f.calls.find(call => call.args.includes("upgrade")).options.env.GIT_LFS_SKIP_SMUDGE, "1");
  assert.equal(f.calls.at(-1).command, "/bin/bash");
});

test("Mac bootstrap uses only Codex device approval and updates only the official CLI once", () => {
  const f = bootstrapFixture({ signedOut: true, unsupported: true, configured: false, installed: false });
  bootstrapMac({ platform: "darwin", home: "/Users/Editor Mac", run: f.run });
  assert.equal(f.calls.filter(call => call.command === "npm").length, 1);
  assert.ok(f.calls.find(call => call.command === "npm").args.includes("@openai/codex@latest"));
  assert.ok(f.calls.some(call => call.args.includes("--device-auth")));
  assert.equal(f.calls.some(call => call.command === "gh"), false);
  assert.equal(f.calls.some(call => call.args.includes("--with-token")), false);
});

test("unreachable public repository stops before marketplace changes", () => {
  const f = bootstrapFixture({ denied: true });
  assert.throws(() => bootstrapMac({ platform: "darwin", run: f.run }), /Cannot reach the public Zura Premiere Reels repository/);
  assert.equal(f.calls.some(call => call.args.includes("upgrade") || call.args.includes("remove")), false);
});
test("Mac migration removes the retired Reels plugin only after successful public setup", () => {
  const f = bootstrapFixture({ legacy: true });
  bootstrapMac({ platform: "darwin", run: f.run });
  assert.deepEqual(f.calls.at(-1).args, ["plugin", "remove", "zura-premiere-reels@oa-motion-software"]);
  assert.equal(f.calls.at(-2).command, "/bin/bash");
  const failed = bootstrapFixture({ legacy: true, setupFails: true });
  assert.throws(() => bootstrapMac({ platform: "darwin", run: failed.run }), /failed/);
  assert.equal(failed.calls.some(c => c.args.join(" ") === "plugin remove zura-premiere-reels@oa-motion-software"), false);
});
