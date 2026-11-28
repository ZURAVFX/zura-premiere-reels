import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { configurePluginMcp, readInstalledRuntime } from "../scripts/configure-plugin-mcp.mjs";

const win = process.platform === "win32";
const runtime = await readInstalledRuntime();
await configurePluginMcp({ pluginRoot: fileURLToPath(new URL("..", import.meta.url)), runtime });
const sourceRoot = dirname(dirname(runtime.entrypoint));
const require = createRequire(join(sourceRoot, "package.json"));
const { Client } = await import(pathToFileURL(require.resolve("@modelcontextprotocol/client")).href);
const { StdioClientTransport } = await import(pathToFileURL(require.resolve("@modelcontextprotocol/client/stdio")).href);
const client = new Client({ name: "zura-installed-runtime-check", version: "1.0.0" });
const minimalPath = win ? [join(process.env.SystemRoot, "System32"), join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0")].join(";") : "/usr/bin:/bin";
const env = Object.fromEntries(Object.entries(process.env).filter(([key, value]) => key.toLowerCase() !== "path" && typeof value === "string"));
const transport = new StdioClientTransport({ command: runtime.node, args: [join(sourceRoot, "dist", "index.js")], env: { ...env, PATH: minimalPath, PREMIERE_MCP_TOOL_PACKS: "reels", PREMIERE_MCP_TELEMETRY: "off" } });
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
  console.log(`Installed ${process.platform} MCP passed its package smoke check with a minimal desktop PATH; ${tools.length} reels tools advertised. This does not by itself prove a live Premiere connection.`);
} finally { await client.close(); }
