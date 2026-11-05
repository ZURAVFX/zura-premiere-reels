#!/usr/bin/env python3
"""Local Parakeet transcription to one-word-per-cue SRT. No media upload."""

import argparse
import json
import math
import os
import platform
import subprocess
import tempfile
import wave
from pathlib import Path


def stamp(seconds):
    millis = max(0, round(seconds * 1000))
    return f"{millis // 3600000:02}:{millis // 60000 % 60:02}:{millis // 1000 % 60:02},{millis % 1000:03}"


def valid_word(text, start, end):
    return bool(text.strip()) and math.isfinite(start) and math.isfinite(end) and end > start >= 0


def mlx_words(wav, cache):
    from parakeet_mlx import from_pretrained

    model = from_pretrained("mlx-community/parakeet-tdt-0.6b-v3", cache_dir=str(cache))
    result = model.transcribe(str(wav), chunk_duration=120.0, overlap_duration=15.0)
    return [(str(token.text).strip(), float(token.start), float(token.end))
            for sentence in result.sentences for token in sentence.tokens]


def onnx_words(chunks, cache):
    import onnx_asr

    existing_model = cache / "parakeet-tdt-0.6b-v3-int8"
    model_path = existing_model if existing_model.is_dir() else cache / "parakeet-int8"
    model = onnx_asr.load_model("nemo-parakeet-tdt-0.6b-v3", str(model_path), quantization="int8")
    vad = onnx_asr.load_vad("silero", str(cache / "silero-vad"))
    timed = model.with_vad(vad, max_speech_duration_s=20).with_timestamps()
    words = []
    elapsed = 0.0
    for chunk_number, wav in enumerate(chunks, 1):
        print(f"Zura: transcribing ONNX audio chunk {chunk_number}/{len(chunks)}", flush=True)
        for item in timed.recognize(str(wav)):
            groups = []
            current = None
            for token, offset in zip(item.tokens, item.timestamps):
                if not token:
                    continue
                if token[0].isspace() or current is None:
                    if current is not None:
                        groups.append(current)
                    current = [token.strip(), float(item.start) + float(offset)]
                else:
                    current[0] += token
            if current is not None:
                groups.append(current)
            for index, (text, start) in enumerate(groups):
                end = min(float(item.end), groups[index + 1][1] if index + 1 < len(groups) else float(item.end))
                words.append((text.strip(), elapsed + start, elapsed + max(start + 0.08, end)))
        with wave.open(str(wav), "rb") as audio:
            elapsed += audio.getnframes() / audio.getframerate()
    return words


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--cache", required=True, type=Path)
    parser.add_argument("--backend", choices=("mlx", "onnx"), required=True)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()
    source = args.input.resolve(strict=True)
    args.cache.mkdir(parents=True, exist_ok=True)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    identity = {"path": str(source), "size": source.stat().st_size, "mtime_ns": source.stat().st_mtime_ns, "backend": args.backend}
    receipt = args.output.with_suffix(args.output.suffix + ".source.json")
    if not args.force and args.output.is_file() and receipt.is_file():
        if json.loads(receipt.read_text(encoding="utf-8")) == identity and args.output.stat().st_size > 0:
            print(json.dumps({"status": "reused", "srt": str(args.output)}))
            return
    if args.backend == "mlx" and not (platform.system() == "Darwin" and platform.machine() == "arm64"):
        raise RuntimeError("MLX requires native Apple Silicon. Use the ONNX backend here.")
    with tempfile.TemporaryDirectory(prefix="zura-parakeet-") as scratch:
        if args.backend == "mlx":
            wav = Path(scratch) / "audio.wav"
            subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(source), "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", str(wav)], check=True)
            raw = mlx_words(wav, args.cache)
        else:
            pattern = str(Path(scratch) / "audio-%04d.wav")
            subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(source), "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", "-f", "segment", "-segment_time", "180", "-reset_timestamps", "1", pattern], check=True)
            chunks = sorted(Path(scratch).glob("audio-*.wav"))
            if not chunks:
                raise RuntimeError("FFmpeg did not extract any audio chunks from the source.")
            raw = onnx_words(chunks, args.cache)
    words = []
    for text, start, end in raw:
        if not valid_word(text, start, end):
            continue
        parts = text.split()
        if not parts:
            continue
        for position, part in enumerate(parts):
            part_start = start + (end - start) * position / len(parts)
            part_end = start + (end - start) * (position + 1) / len(parts)
            if not any(char.isalnum() for char in part) and words:
                prior = words[-1]
                words[-1] = (prior[0] + part, prior[1], max(prior[2], part_end))
            else:
                words.append((part, part_start, part_end))
    if not words:
        raise RuntimeError("Parakeet returned no usable word timings; output was not replaced.")
    payload = "\n\n".join(f"{index}\n{stamp(start)} --> {stamp(end)}\n{text}" for index, (text, start, end) in enumerate(words, 1)) + "\n"
    pending = args.output.with_suffix(args.output.suffix + ".tmp")
    pending.write_text(payload, encoding="utf-8")
    os.replace(pending, args.output)
    receipt.write_text(json.dumps(identity), encoding="utf-8")
    print(json.dumps({"status": "transcribed", "backend": args.backend, "words": len(words), "last_word_end": words[-1][2], "srt": str(args.output)}))


if __name__ == "__main__":
    main()
