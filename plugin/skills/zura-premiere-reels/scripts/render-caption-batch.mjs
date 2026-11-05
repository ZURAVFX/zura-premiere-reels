#!/usr/bin/env node
// One deterministic Caption Studio renderer session. No Computer Use or file picker.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir, platform } from "node:os";
import { join, resolve, dirname } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";

import { movieExpectations, probeCaptionMovie, movieDiskBridge, installMoviePicker } from "./caption-movie.mjs";

const args = process.argv.slice(2);
const at = args.indexOf("--manifest");
const projectsAt = args.indexOf("--projects-dir");
const outputAt = args.indexOf("--output-root");
const selectionAt = args.indexOf("--selection");
if (selectionAt < 0 || !args[selectionAt + 1]) throw new Error("A saved --selection <preset JSON> is required so every project uses the verified preset.");
const selection = JSON.parse(readFileSync(resolve(args[selectionAt + 1]), "utf8"));
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const digest = value => `sha256:${createHash("sha256").update(JSON.stringify(canonical(value))).digest("hex")}`;
if (!selection.selectedPreset || !selection.settings || digest(selection.settings) !== selection.settings_sha256) throw new Error("The saved Caption Studio preset selection is invalid or has changed.");
if (at < 0 && (projectsAt < 0 || outputAt < 0)) throw new Error("Usage: node render-caption-batch.mjs --projects-dir <Caption Studio Projects> --output-root <Overlay Videos> | --manifest <render manifest.json>");
const manifestPath = at >= 0 ? resolve(args[at + 1]) : null;
const projectsDir = projectsAt >= 0 ? resolve(args[projectsAt + 1]) : null;
const outputRoot = outputAt >= 0 ? resolve(args[outputAt + 1]) : null;
const entries = manifestPath
  ? JSON.parse(readFileSync(manifestPath, "utf8")).reels
  : readdirSync(projectsDir).filter(name => name.endsWith(".oa-caption-project.json")).sort().map(name => ({ project: join(projectsDir, name), output: join(outputRoot, name.replace(/\.oa-caption-project\.json$/, "")) }));
if (!Array.isArray(entries) || !entries.length) throw new Error("The render manifest needs a non-empty reels array.");
const verified = entries.map((entry, index) => {
  const projectPath = resolve(manifestPath ? dirname(manifestPath) : projectsDir, entry.project);
  const output = resolve(manifestPath ? dirname(manifestPath) : outputRoot, entry.output);
  const project = JSON.parse(readFileSync(projectPath, "utf8"));
  if (project.format !== "oa-caption-project" || !Array.isArray(project.words) || !project.words.length || !project.settings || !Number.isFinite(project.settings.fps) || project.settings.fps <= 0) throw new Error(`Invalid Caption Studio project ${index + 1}.`);
  if (project.selectedPreset !== selection.selectedPreset || digest(project.settings) !== selection.settings_sha256) throw new Error(`Caption project ${index + 1} differs from the saved preset selection.`);
  if (Array.isArray(project.segmentations) && project.segmentations.length) throw new Error(`Project ${index + 1} has object masks; the source video is needed to render those.`);
  if (existsSync(output) && readdirSync(output).length) throw new Error(`Output is not empty: ${output}. Use a fresh folder for each render.`);
  const expected = movieExpectations(project);
  return { projectPath, output, preset: project.selectedPreset, settingsHash: selection.settings_sha256, fontFamily: project.settings.fontFamily, fontSize: project.settings.fontSize, expected };
});

const ffprobe = spawnSync(process.env.FFPROBE || 'ffprobe', ['-version'], { encoding: 'utf8', windowsHide: true, timeout: 10000 });
if (ffprobe.error || ffprobe.status !== 0) throw new Error('FFprobe is required before caption export. Run the packaged prerequisites or set FFPROBE to its executable.');

const runtime = process.env.ZURA_CAPTION_RUNTIME || (platform() === "win32" ? join(process.env.LOCALAPPDATA || homedir(), "ZuraPremiereReels", "caption-runtime") : join(homedir(), "Library", "Caches", "ZuraPremiereReels", "caption-runtime"));
const dependencyRoot = join(runtime, "browser-driver");
const packagePath = join(dependencyRoot, "package.json");
mkdirSync(dependencyRoot, { recursive: true });
if (!existsSync(packagePath)) {
  writeFileSync(packagePath, JSON.stringify({ name: "zura-caption-browser-driver", private: true, version: "1.0.0" }));
}
if (!existsSync(join(dependencyRoot, "node_modules", "playwright-core", "package.json"))) {
  const npmCli = join(dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
  const npm = platform() === "win32" && existsSync(npmCli) ? process.execPath : "npm";
  const npmArgs = platform() === "win32" && npm === process.execPath ? [npmCli] : [];
  const install = spawnSync(npm, [...npmArgs, "install", "--prefix", dependencyRoot, "--no-audit", "--no-fund", "playwright-core@1.58.2"], { stdio: "inherit", windowsHide: true });
  if (install.error || install.status !== 0) throw new Error(`Playwright driver install failed: ${install.error?.message || install.status}`);
}
const require = createRequire(packagePath);
const { chromium } = require("playwright-core");
let context;
let browser;
for (const channel of (process.env.ZURA_CAPTION_BROWSER_EXECUTABLE ? [undefined] : ["chrome", "msedge", undefined])) {
  try {
    if (!channel && !process.env.ZURA_CAPTION_BROWSER_EXECUTABLE && !existsSync(chromium.executablePath())) {
      const cli = join(dependencyRoot, "node_modules", "playwright-core", "cli.js");
      const install = spawnSync(process.execPath, [cli, "install", "chromium"], { stdio: "inherit", windowsHide: true });
      if (install.error || install.status !== 0) throw new Error(`Chromium install failed: ${install.error?.message || install.status}`);
    }
    browser = await chromium.launch({ ...(process.env.ZURA_CAPTION_BROWSER_EXECUTABLE ? { executablePath: process.env.ZURA_CAPTION_BROWSER_EXECUTABLE } : channel ? { channel } : {}), headless: true, dumpio: Boolean(process.env.ZURA_CAPTION_DEBUG), args: ["--disable-background-timer-throttling"] });
    context = await browser.newContext({ acceptDownloads: true });
    break;
  } catch (error) {
    if (!channel) throw error;
  }
}
const page = await context.newPage();
let bridge;
await page.exposeBinding("__zuraMovieIO", (_source, request) => {
  if (!bridge) throw new Error("No caption render is active.");
  return bridge.request(request);
});
await page.addInitScript(installMoviePicker);
if (process.env.ZURA_CAPTION_DEBUG) {
  page.on("crash", () => console.error("Caption Studio page crashed."));
  page.on("close", () => console.error("Caption Studio page closed."));
  context.on("close", () => console.error("Caption Studio browser context closed."));
  page.on("pageerror", error => console.error("Caption Studio page error:", error.message));
}
page.on("dialog", dialog => dialog.accept());
try {
  await page.goto(process.env.ZURA_CAPTION_STUDIO_URL || "https://oa-caption-studio-beta.vercel.app/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".topbar-load-project input[type=file]").waitFor({ state: "attached", timeout: 30000 });
  for (let index = 0; index < verified.length; index++) {
    const entry = verified[index];
    await page.locator(".topbar-load-project input[type=file]").setInputFiles(entry.projectPath);
    await page.locator(".source-chip").click();
    try {
      await page.waitForFunction(name => document.querySelector(".project-status")?.textContent?.includes(`Loaded ${name}`), entry.projectPath.split(/[\\/]/).at(-1), { timeout: 30000 });
    } catch (error) {
      const status = await page.locator(".project-status, .source-chip").allTextContents();
      throw new Error(`Caption Studio did not load ${entry.projectPath}: ${status.join(" | ") || error.message}`);
    }
    await page.getByRole("button", { name: "Close project settings" }).click();
    await page.locator(".topbar-actions button.lime-button").click();
    const button = page.getByRole("button", { name: "EXPORT TRANSPARENT MOV" });
    await button.waitFor({ state: "visible" });
    const fontReady = await page.evaluate(async ({ family, size }) => {
      const weight = family === "Neue Haas Display Medium" ? 600 : family === "Avenir Black" ? 900 : 700;
      const spec = `${weight} ${Math.max(8, size || 40)}px "${family.replace(/["\\]/g, "")}"`;
      await document.fonts.load(spec);
      await document.fonts.ready;
      return document.fonts.check(spec);
    }, { family: entry.fontFamily || "DM Sans", size: entry.fontSize });
    if (!fontReady) throw new Error(`Caption font did not load for reel ${index + 1}: ${entry.fontFamily}`);
    if (existsSync(entry.output) && readdirSync(entry.output).length) throw new Error(`Output changed during the batch: ${entry.output}. Use a fresh folder.`);
    mkdirSync(entry.output, { recursive: true });
    const partial = join(entry.output, "captions.mov.partial");
    const movie = join(entry.output, "captions.mov");
    bridge = movieDiskBridge(partial);
    try {
      await page.evaluate(() => { window.__zuraMovieState = 'ready'; });
      await button.click();
      await page.waitForFunction(() => ['closed', 'aborted'].includes(window.__zuraMovieState) || /failed|cancelled|no frames|original video|duration to load|invalid.*timing/i.test(document.querySelector('.export-status')?.textContent || ''), null, { timeout: 900000 });
      if (!bridge.closed) throw new Error(`Caption MOV export failed or was cancelled for reel ${index + 1}: ${await page.locator(".export-status").innerText()}`);
      const metadata = probeCaptionMovie(partial, entry.expected);
      const receipt = {
        format: "zura-caption-render", version: 2, media_type: "video", file: "captions.mov",
        preset: entry.preset, settings_sha256: entry.settingsHash,
        source_duration_seconds: entry.expected.source_duration_seconds, ...metadata,
      };
      renameSync(partial, movie);
      writeFileSync(join(entry.output, "caption-render.json"), `${JSON.stringify(receipt, null, 2)}\n`, { flag: 'wx' });
      console.log(JSON.stringify({ reel: index + 1, ...metadata, output: movie, receipt: join(entry.output, "caption-render.json") }));
    } finally {
      bridge.discard();
      bridge = undefined;
    }
  }
} finally {
  await context.close();
  await browser.close();
}
