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
  await writeFile(join(plugin, ".mcp.json"), JSON.stringify({ mcpServers: { "zura-premiere-mcp": { title: "Zura", command: "zura-premiere-mcp", env: { EXISTING: "preserve" } }, other: { command: "unchanged" } } }));
  const bytes = Buffer.from("fixture ZIP bytes; native extraction is separately tested in macOS CI");
  const hash = createHash("sha256").update(bytes).digest("hex");
  const manifest = { source_repository: "https://github.com/ZURAVFX/zura-premiere-mcp", source_commit: "a".repeat(40), source_package_version: "1.23.0", bundled_source_sha256: hash, bundled_source_bytes: bytes.length };
  await writeFile(join(plugin, "assets", "zura-premiere-mcp-source.zip"), bytes);
  await writeFile(join(plugin, "assets", "zura-premiere-mcp-source.manifest.json"), JSON.stringify(manifest));
  const source = join(root, "Library", "Application Support", "Adobe", "ZuraPremiereReelsMCP", `plugin-source-${hash.slice(0, 16)}`);
  const install = async () => {
    await mkdir(join(source, "scripts"), { recursive: true });
    await mkdir(join(source, "dist"), { recursive: true });
    await writeFile(join(source, "package.json"), JSON.stringify({ name: "zura-premiere-mcp", version: "1.23.0" }));
    await writeFile(join(source, "scripts", "install-zura-premiere-mcp.sh"), "fixture");
    await writeFile(join(source, "dist", "index.js"), "fixture");
  };
  return { root, plugin, source, manifest, install, runtime: { node: process.execPath, entrypoint: join(source, "dist", "index.js") } };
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

function mcpFixture(runtime, { mismatch = false, failed = false } = {}) {
  const calls = [];
  const run = (command, args, options) => {
    calls.push({ command, args, options });
    return { status: failed ? 1 : 0, stdout: JSON.stringify([{ name: "zura-premiere-mcp", enabled: true, transport: { type: "stdio", command: mismatch ? "node" : runtime.node, args: [runtime.entrypoint], env: { PREMIERE_MCP_TOOL_PACKS: "reels" } } }]) };
  };
  const invocation = call => process.platform === "win32" ? Buffer.from(call.args.at(-1), "base64").toString("utf16le") : call.args.join(" ");
  return { calls, run, invocation };
}

test("registers and verifies the effective absolute runtime without rewriting plugin caches", async t => {
  const f = await fixture(t);
  await f.install();
  const mcp = mcpFixture(f.runtime);
  const original = await readFile(join(f.plugin, ".mcp.json"), "utf8");
  const result = await configurePluginMcp({ pluginRoot: f.plugin, runtime: f.runtime, codexHome: join(f.root, "empty Codex"), run: mcp.run });
  const config = JSON.parse(await readFile(join(f.plugin, ".mcp.json"), "utf8"));
  assert.deepEqual(result, f.runtime);
  assert.equal(await readFile(join(f.plugin, ".mcp.json"), "utf8"), original);
  assert.ok(mcp.invocation(mcp.calls[0]).includes("EXISTING=preserve"));
  assert.ok(mcp.invocation(mcp.calls[0]).includes("PREMIERE_MCP_TOOL_PACKS=reels"));
  assert.equal(mcp.calls[1].options.encoding, "utf8");
  assert.equal(mcp.calls[0].options.env.CODEX_HOME, join(f.root, "empty Codex"));
  assert.deepEqual(config.mcpServers.other, { command: "unchanged" });
  await assert.rejects(configurePluginMcp({ pluginRoot: f.plugin, runtime: { node: "node", entrypoint: "server.js" } }), /absolute/);
});

test("removes only known standalone duplicates, not another MCP or the plugin itself", async t => {
  const f = await fixture(t);
  await f.install();
  const codexHome = join(f.root, "Codex");
  await mkdir(codexHome);
  await writeFile(join(codexHome, "config.toml"), '[mcp_servers."premiere-reels"]\ncommand="old"\n[mcp_servers."zura-premiere-mcp"]\ncommand="replace"\n[mcp_servers.unrelated]\ncommand="keep"\n');
  const mcp = mcpFixture(f.runtime);
  await configurePluginMcp({ pluginRoot: f.plugin, runtime: f.runtime, codexHome, run: mcp.run });
  assert.equal(mcp.calls.length, 3);
  assert.ok(mcp.invocation(mcp.calls[0]).includes("premiere-reels"));
  assert.equal(mcp.calls.some(call => mcp.invocation(call).includes("unrelated")), false);
});

test("failed registration or stale effective configuration never reports success", async t => {
  const f = await fixture(t);
  await f.install();
  await assert.rejects(configurePluginMcp({ pluginRoot: f.plugin, runtime: f.runtime, codexHome: f.root, run: mcpFixture(f.runtime, { failed: true }).run }), /failed/);
  await assert.rejects(configurePluginMcp({ pluginRoot: f.plugin, runtime: f.runtime, codexHome: f.root, run: mcpFixture(f.runtime, { mismatch: true }).run }), /Setup is not complete/);
});

test("real official CLI resolves one runtime across repeated setup with spaced paths", { skip: process.env.ZURA_TEST_REAL_CODEX !== "1" }, async t => {
  const f = await fixture(t);
  await f.install();
  const codexHome = join(f.root, "isolated Codex");
  await mkdir(codexHome);
  await writeFile(join(codexHome, "config.toml"), '[mcp_servers.unrelated]\ncommand="keep"\n');
  for (let attempt = 0; attempt < 2; attempt++) {
    assert.deepEqual(await configurePluginMcp({ pluginRoot: f.plugin, runtime: f.runtime, codexHome }), f.runtime);
  }
  assert.ok((await readFile(join(codexHome, "config.toml"), "utf8")).includes('command = "keep"'));
  assert.deepEqual(await configurePluginMcp({ pluginRoot: f.plugin, runtime: f.runtime, codexHome: join(f.root, "fresh Codex") }), f.runtime);
});

test("reads the macOS runtime independently of Windows environment variables", async t => {
  const f = await fixture(t);
  const directory = join(f.root, "Library", "Application Support", "Adobe", "ZuraPremiereMCP");
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "runtime.json"), JSON.stringify(f.runtime));
  assert.deepEqual(await readInstalledRuntime("darwin", f.root, undefined), f.runtime);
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
