import assert from "node:assert/strict";
import { dirname, join, isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { readInstalledRuntime } from "../scripts/configure-plugin-mcp.mjs";

const win = process.platform === "win32";
const command = win ? join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe") : "codex";
const args = win ? ["-NoProfile", "-NonInteractive", "-Command", "& (Get-Command codex.cmd -ErrorAction Stop).Source mcp list --json; exit $LASTEXITCODE"] : ["mcp", "list", "--json"];
const listed = spawnSync(command, args, { encoding: "utf8", timeout: 45000, windowsHide: true });
assert.equal(listed.status, 0, listed.stderr);
const servers = JSON.parse(listed.stdout).filter(server => server.name === "zura-premiere-mcp");
assert.equal(servers.length, 1);
assert.equal(servers[0].enabled, true);
const config = servers[0].transport;
const runtime = await readInstalledRuntime();
assert.ok(isAbsolute(config.command));
assert.deepEqual(config.args, [runtime.entrypoint]);
assert.equal(config.env.PREMIERE_MCP_TOOL_PACKS, "reels");
const sourceRoot = dirname(dirname(runtime.entrypoint));
const require = createRequire(join(sourceRoot, "package.json"));
const { Client } = await import(pathToFileURL(require.resolve("@modelcontextprotocol/client")).href);
const { StdioClientTransport } = await import(pathToFileURL(require.resolve("@modelcontextprotocol/client/stdio")).href);
const client = new Client({ name: "zura-installed-runtime-check", version: "1.0.0" });
const minimalPath = win ? [join(process.env.SystemRoot, "System32"), join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0")].join(";") : "/usr/bin:/bin";
const env = Object.fromEntries(Object.entries(process.env).filter(([key, value]) => key.toLowerCase() !== "path" && typeof value === "string"));
const transport = new StdioClientTransport({ command: config.command, args: config.args, env: { ...env, ...config.env, PATH: minimalPath, PREMIERE_MCP_TELEMETRY: "off" } });
try {
  await client.connect(transport);
  const tools = (await client.listTools()).tools;
  assert.ok(tools.length > 0 && tools.length <= 90);
  assert.ok(tools.some(tool => tool.name === "set_static_clip_framing_batch"));
  assert.ok(tools.some(tool => tool.name === "plan_centered_shot_framing"));
  for (const name of ["get_effect_properties", "set_effect_property", "get_keyframes", "add_keyframe", "remove_keyframe", "remove_keyframe_range", "set_keyframe_interpolation", "get_value_at_time"]) {
    assert.ok(tools.find(tool => tool.name === name)?.inputSchema.properties.effect_index, `${name} must select an exact effect instance`);
  }
  assert.ok(tools.find(tool => tool.name === "add_adjustment_layer")?.inputSchema.properties.source_node_id);
  for (const name of ['open_project', 'close_project']) assert.ok(tools.some(tool => tool.name === name));
  assert.ok(tools.find(tool => tool.name === 'remove_keyframe_range')?.inputSchema.properties.disable_animation);
  assert.ok(tools.find(tool => tool.name === 'color_correct')?.inputSchema.properties.effect_index);
  const valueSchema = tools.find(tool => tool.name === 'add_keyframe')?.inputSchema.properties.value;
  assert.ok(JSON.stringify(valueSchema).includes('array'), 'Native vector keyframes must be advertised');
  assert.ok(!tools.some(tool => ["execute_extendscript", "send_raw_script", "evaluate_expression"].includes(tool.name)));
  console.log(`Installed ${process.platform} MCP started with a minimal desktop PATH; ${tools.length} reels tools advertised. This does not by itself prove a live Premiere connection.`);
} finally { await client.close(); }
