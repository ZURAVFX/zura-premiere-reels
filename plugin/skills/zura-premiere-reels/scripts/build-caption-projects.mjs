#!/usr/bin/env node

import { readFile, mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
function option(name) {
  const index = args.indexOf(name);
  if (index < 0 || !args[index + 1]) throw new Error(`Missing ${name} <path>.`);
  return resolve(args[index + 1]);
}
const round = value => Math.round(value * 1000) / 1000;

function jsonlWords(input) {
  const words = [];
  for (const [lineNumber, line] of input.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const row = JSON.parse(line);
    if (!Array.isArray(row.tokens) || !Array.isArray(row.token_timestamps) || row.tokens.length !== row.token_timestamps.length) {
      throw new Error(`Transcript JSONL line ${lineNumber + 1} lacks matching tokens and timestamps.`);
    }
    let groups = [];
    let current;
    for (let i = 0; i < row.tokens.length; i++) {
      const token = row.tokens[i];
      if (!token) continue;
      if (/^\s/.test(token) || !current) {
        if (current) groups.push(current);
        current = { text: token.trim(), start: row.start + row.token_timestamps[i] };
      } else current.text += token;
    }
    if (current) groups.push(current);
    for (let i = 0; i < groups.length; i++) {
      const text = groups[i].text.replace(/\s+/g, " ").trim();
      if (!/[\p{L}\p{N}]/u.test(text)) {
        if (words.length) words[words.length - 1].text += text;
        continue;
      }
      const start = groups[i].start;
      const next = groups[i + 1]?.start ?? row.end;
      words.push({ text, start, end: Math.max(start + 0.08, Math.min(next, row.end)) });
    }
  }
  return words;
}

function srtWords(input) {
  const toSeconds = stamp => {
    const match = stamp.match(/^(\d+):(\d+):(\d+)[,.](\d+)$/);
    if (!match) throw new Error(`Invalid SRT time: ${stamp}`);
    return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number(match[4]) / 1000;
  };
  const words = [];
  for (const block of input.trim().split(/\r?\n\s*\r?\n/)) {
    const lines = block.split(/\r?\n/);
    const timeIndex = lines.findIndex(line => line.includes(" --> "));
    if (timeIndex < 0) continue;
    const [from, to] = lines[timeIndex].split(" --> ");
    const text = lines.slice(timeIndex + 1).join(" ").replace(/<[^>]*>/g, "").trim();
    if (!text) continue;
    const tokens = text.split(/\s+/);
    if (tokens.length !== 1) throw new Error("Expected word-level SRT; a cue contains several words. Export word-level SRT from Caption Studio.");
    words.push({ text, start: toSeconds(from.trim()), end: toSeconds(to.trim()) });
  }
  return words;
}

function mapWords(words, segments, wordsPerLine) {
  let timeline = 0;
  const mapped = [];
  for (const [sourceIn, sourceOut] of segments) {
    for (const word of words) {
      if (word.end <= sourceIn || word.start >= sourceOut) continue;
      if (word.start < sourceIn && word.end - sourceIn < 0.05) continue;
      const start = round(timeline + Math.max(word.start, sourceIn) - sourceIn);
      const end = round(timeline + Math.min(word.end, sourceOut) - sourceIn);
      if (end > start) mapped.push({ ...word, start, end });
    }
    timeline += sourceOut - sourceIn;
  }
  // Caption Studio treats any explicit break as a fully authored layout.
  // Materialise the automatic layout before adding speaker breaks, otherwise
  // one S2 boundary disables grouping for the rest of the reel.
  if (!words.some(word => word.lineBreakAfter !== undefined)) {
    const lineSize = Math.max(1, Math.round(wordsPerLine));
    let count = 0;
    for (let index = 0; index < mapped.length; index++) {
      count++;
      const next = mapped[index + 1];
      const speakerChange = next && mapped[index].speaker !== undefined && next.speaker !== undefined && mapped[index].speaker !== next.speaker;
      mapped[index].lineBreakAfter = Boolean(next && (count >= lineSize || speakerChange));
      if (mapped[index].lineBreakAfter) count = 0;
    }
  }
  for (let index = 1; index < mapped.length; index++) {
    if (mapped[index - 1].speaker !== undefined && mapped[index].speaker !== undefined && mapped[index - 1].speaker !== mapped[index].speaker) mapped[index - 1].lineBreakAfter = true;
  }
  return { words: mapped, duration: round(timeline) };
}

try {
  const selection = JSON.parse(await readFile(option("--selection"), "utf8"));
  const transcriptPath = option("--transcript");
  const transcript = await readFile(transcriptPath, "utf8");
  const manifest = JSON.parse(await readFile(option("--manifest"), "utf8"));
  const outputDir = option("--output-dir");
  if (!selection.selectedPreset || !selection.settings || !Number.isFinite(manifest.source_fps) || manifest.source_fps <= 0 || !Array.isArray(manifest.reels)) {
    throw new Error("Selection or manifest is incomplete.");
  }
  const sourceWords = transcriptPath.toLowerCase().endsWith(".srt") ? srtWords(transcript)
    : transcriptPath.toLowerCase().endsWith(".json") ? JSON.parse(transcript).words : jsonlWords(transcript);
  if (!Array.isArray(sourceWords) || sourceWords.some(word => typeof word.text !== "string" || !Number.isFinite(word.start) || !Number.isFinite(word.end) || word.end <= word.start || (word.speaker !== undefined && word.speaker !== 1 && word.speaker !== 2))) throw new Error("Transcript needs valid timed words with optional speaker 1 or 2.");
  const turns = manifest.speaker_turns;
  if (turns !== undefined) {
    if (!Array.isArray(turns) || turns.some(turn => !Number.isFinite(turn.start) || !Number.isFinite(turn.end) || turn.start < 0 || turn.end <= turn.start || ![1, 2].includes(turn.speaker))) throw new Error("speaker_turns needs source-time start/end and speaker 1 or 2.");
    const ordered = [...turns].sort((a, b) => a.start - b.start);
    if (ordered.some((turn, index) => index > 0 && turn.start < ordered[index - 1].end)) throw new Error("Speaker turns overlap; resolve overlapping speech before rendering.");
    for (const word of sourceWords) {
      const midpoint = (word.start + word.end) / 2;
      const turn = ordered.find(turn => midpoint >= turn.start && midpoint < turn.end);
      if (turn) word.speaker = turn.speaker;
    }
  }
  if (!sourceWords.length) throw new Error("No timed transcript words were found.");
  // A named batch palette overrides per-reel protagonist colours. Keep source
  // identities until after selecting retained words so removed/unknown speech
  // cannot affect the delivered palette or cause an unrelated validation error.
  const palette = manifest.speaker_palette;
  const isV4V = /v4v/i.test(selection.selectedPreset);
  if (palette !== undefined && (!palette || Array.isArray(palette) || typeof palette !== 'object' || !Object.keys(palette).length || Object.entries(palette).some(([speaker, role]) => !['1', '2'].includes(speaker) || ![1, 2].includes(role)))) throw new Error('speaker_palette must map source speaker IDs 1/2 to preset palette slots 1/2.');
  if (isV4V && !palette) throw new Error('V4V needs an explicit batch speaker_palette from confirmed identities and the resolved preset colours; do not swap colours by reel lead.');
  if (isV4V && palette['1'] !== undefined && palette['1'] === palette['2']) throw new Error('V4V speakers need distinct palette slots.');
  await mkdir(outputDir, { recursive: true });
  for (const reel of manifest.reels) {
    if (typeof reel.title !== "string" || !reel.title.trim() || /[\\/]/.test(reel.title) || !Array.isArray(reel.segments) || !reel.segments.length) throw new Error("A reel needs a safe title and segments.");
    for (const segment of reel.segments) {
      if (!Array.isArray(segment) || segment.length !== 2 || !segment.every(Number.isFinite) || segment[0] < 0 || segment[1] <= segment[0]) throw new Error(`Invalid source segment in ${reel.title}.`);
    }
    if (!Number.isFinite(selection.settings.wordsPerLine) || selection.settings.wordsPerLine < 1) throw new Error("Preset needs a positive wordsPerLine for caption grouping.");
    if (reel.primary_speaker !== undefined && ![1, 2].includes(reel.primary_speaker)) throw new Error('primary_speaker must be source speaker 1 or 2.');
    // Source identity is stable; use a fixed batch map when supplied, otherwise local lead roles.
    // Never mutate sourceWords: the same person may lead another reel.
    const roleWords = !palette && reel.primary_speaker === 2 ? sourceWords.map(word => ({ ...word, ...(word.speaker === undefined ? {} : { speaker: word.speaker === 2 ? 1 : 2 }) })) : sourceWords;
    const mapped = mapWords(roleWords, reel.segments, selection.settings.wordsPerLine);
    if (palette) {
      for (const word of mapped.words) {
        if (word.speaker === undefined || palette[String(word.speaker)] === undefined) throw new Error(`Unmapped speaker in ${reel.title} at ${word.start}s; confirm the spoken identity before rendering.`);
        word.speaker = palette[String(word.speaker)];
      }
    }
    // Caption punctuation only: preserve original transcript, timings and speaker roles.
    // A standalone dash token is omitted; embedded punctuation becomes a comma or space.
    const words = mapped.words.map(word => ({ ...word, text: word.text.replace(/\s*\u2014\s*/g, ', ').replace(/^,\s*|,\s*$/g, '').trim() })).filter(word => word.text);
    const duration = mapped.duration;
    if (!words.length) throw new Error(`No words mapped into ${reel.title}.`);
    const project = {
      format: "oa-caption-project", version: 5, sourceDuration: duration, sourceName: reel.title, sourceFps: manifest.source_fps,
      settings: selection.settings, words, selectedPreset: selection.selectedPreset, currentTime: 0,
    };
    const output = join(outputDir, `${reel.title}.oa-caption-project.json`);
    await writeFile(output, JSON.stringify(project, null, 2), "utf8");
    console.log(`${reel.title}: ${words.length} words, ${duration}s`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
