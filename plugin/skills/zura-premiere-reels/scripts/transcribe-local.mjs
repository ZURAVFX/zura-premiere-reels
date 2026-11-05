#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir, arch, platform } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
function option(flag) {
  const index = args.indexOf(flag);
  if (index < 0 || !args[index + 1]) throw new Error(`Missing ${flag} <path>.`);
  return resolve(args[index + 1]);
}
function run(command, parameters) {
  const result = spawnSync(command, parameters, { stdio: "inherit", windowsHide: true });
  if (result.error || result.status !== 0) {
    const cause = result.error?.message || (result.signal ? `terminated by ${result.signal}` : result.status === null ? "terminated without an exit code or signal" : `exit ${result.status}`);
    throw new Error(`${command} failed: ${cause}`);
  }
}
function usablePython(command, prefix = []) {
  const probe = spawnSync(command, [...prefix, "-c", "import sys; raise SystemExit(not ((3, 10) <= sys.version_info[:2] < (3, 15)))"], { windowsHide: true });
  return probe.status === 0;
}

const input = option("--input");
const output = option("--output");
const nativeMlx = platform() === "darwin" && arch() === "arm64";
const runtime = platform() === "win32" ? join(process.env.LOCALAPPDATA || homedir(), "ZuraPremiereReels", "caption-runtime") : join(homedir(), "Library", "Caches", "ZuraPremiereReels", "caption-runtime");
const modelCache = join(runtime, "models");
const specs = { mlx: "parakeet-mlx==0.5.3", onnx: "onnx-asr[cpu,hub]==0.12.0" };
const script = join(dirname(fileURLToPath(import.meta.url)), "transcribe-parakeet.py");
mkdirSync(runtime, { recursive: true });

// Reuse a completed transcript regardless of which backend produced it.
const receipt = `${output}.source.json`;
if (!args.includes("--force") && existsSync(output) && existsSync(receipt)) {
  try {
    const old = JSON.parse(readFileSync(receipt, "utf8"));
    const current = statSync(input, { bigint: true });
    if (old.path === input && Number(old.size) === Number(current.size) && Number(old.mtime_ns) === Number(current.mtimeNs) && ["mlx", "onnx"].includes(old.backend) && statSync(output).size > 0) {
      process.stdout.write(`${JSON.stringify({ status: "reused", backend: old.backend, srt: output })}\n`);
      process.exit(0);
    }
  } catch { /* Invalid cache receipt: transcribe normally. */ }
}

const ffmpegProbe = spawnSync("ffmpeg", ["-version"], { stdio: "ignore", windowsHide: true });
if (ffmpegProbe.status !== 0) throw new Error("FFmpeg is unavailable to the transcription command. Run Zura setup once to install it and refresh PATH.");

function prepare(backend) {
  const legacyVenv = join(runtime, `venv-${backend}`);
  const legacyPython = platform() === "win32" ? join(legacyVenv, "Scripts", "python.exe") : join(legacyVenv, "bin", "python3");
  const candidates = platform() === "win32" ? [["py", ["-3.12"]], ["py", ["-3"]], ["python", []]] : [["python3.12", []], ["/opt/homebrew/bin/python3.12", []], ["/usr/local/bin/python3.12", []], ["python3.13", []], ["python3", []]];
  const selected = candidates.find(([command, prefix]) => usablePython(command, prefix));
  const selectedVersion = selected && spawnSync(selected[0], [...selected[1], "-c", "import sys; print(f'{sys.version_info.major}{sys.version_info.minor}')"], { encoding: "utf8", windowsHide: true }).stdout.trim();
  const venv = existsSync(legacyPython) && usablePython(legacyPython) ? legacyVenv : join(runtime, `venv-${backend}-py${selectedVersion || "unknown"}-${arch()}`);
  let python = platform() === "win32" ? join(venv, "Scripts", "python.exe") : join(venv, "bin", "python3");
  let cache = modelCache;
  let existing = false;
  if (platform() === "win32" && backend === "onnx") {
    const root = join(process.env.LOCALAPPDATA || homedir(), "ParakeetRuntime");
    const installed = join(root, "Scripts", "python.exe");
    if (existsSync(installed) && spawnSync(installed, ["-c", "import onnx_asr"], { windowsHide: true }).status === 0 && existsSync(join(root, "models", "parakeet-tdt-0.6b-v3-int8"))) {
      python = installed;
      cache = join(root, "models");
      existing = true;
    }
  }
  if (!existsSync(python)) {
    if (!selected) throw new Error("Python 3.10–3.14 is required for local Parakeet. Run Zura setup to install Python 3.12.");
    if (venv !== legacyVenv) process.stderr.write(`Zura: replacing incompatible ${backend} cache with a fresh Python ${selectedVersion} environment.\n`);
    run(selected[0], [...selected[1], "-m", "venv", venv]);
  }
  if (!usablePython(python)) throw new Error(`The cached ${backend} Python environment is incompatible. Repair ${venv} with Python 3.12.`);
  const marker = join(venv, "zura-package.txt");
  if (!existing && (!existsSync(marker) || readFileSync(marker, "utf8").trim() !== specs[backend])) {
    run(python, ["-m", "pip", "install", "--disable-pip-version-check", specs[backend]]);
    writeFileSync(marker, `${specs[backend]}\n`);
  }
  return { python, cache };
}

const forcedBackend = args.includes("--backend") ? args[args.indexOf("--backend") + 1] : null;
if (forcedBackend && !["mlx", "onnx"].includes(forcedBackend)) throw new Error("--backend must be mlx or onnx.");
const backends = forcedBackend ? [forcedBackend] : nativeMlx ? ["mlx", "onnx"] : ["onnx"];
const failures = [];
for (const backend of backends) {
  const failureMarker = join(runtime, "mlx-failed.json");
  if (backend === "mlx" && !forcedBackend && !args.includes("--retry-mlx") && existsSync(failureMarker)) {
    try {
      const failure = JSON.parse(readFileSync(failureMarker, "utf8"));
      if (failure.spec === specs.mlx && failure.arch === arch() && failure.runtimeVersion === 3) {
        process.stderr.write("Zura: skipping previously failed MLX setup; using ONNX Parakeet. Pass --retry-mlx after repairing MLX.\n");
        continue;
      }
    } catch { /* Retry MLX when the marker is unreadable. */ }
  }
  try {
    const { python, cache } = prepare(backend);
    run(python, [script, "--input", input, "--output", output, "--cache", cache, "--backend", backend, ...(args.includes("--force") ? ["--force"] : [])]);
    if (backend === "mlx" && existsSync(failureMarker)) unlinkSync(failureMarker);
    process.exit(0);
  } catch (error) {
    failures.push(`${backend}: ${error.message}`);
    if (backend === "mlx") {
      writeFileSync(failureMarker, JSON.stringify({ runtimeVersion: 3, spec: specs.mlx, arch: arch(), error: error.message, at: new Date().toISOString() }));
      process.stderr.write(`Zura: MLX Parakeet failed (${error.message}). Trying local ONNX Parakeet.\n`);
    }
  }
}
throw new Error(`Local transcription failed. ${failures.join("; ")}`);
