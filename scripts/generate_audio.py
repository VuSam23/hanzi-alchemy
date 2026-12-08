#!/usr/bin/env python3
"""Generate Zh-CN XiaoxiaoNeural .mp3 audio files in assets/audio/ for all pack words."""

import argparse
import asyncio
import json
import sys
from pathlib import Path

VOICE = "zh-CN-XiaoxiaoNeural"
RATE = "-5%"
MAX_CONCURRENCY = 4
MAX_RETRIES = 2


def word_to_filename(word: str) -> str:
    """Convert Hanzi word to URL-safe Unicode hex filename, e.g. 水 -> u6c34.mp3."""
    return "_".join(f"u{ord(ch):x}" for ch in word) + ".mp3"


def collect_unique_words(data_dir: Path) -> list[str]:
    """Collect sorted unique Hanzi keys across all data/pack_*.json files."""
    words: set[str] = set()
    for pack_file in sorted(data_dir.glob("pack_*.json")):
        raw = json.loads(pack_file.read_text(encoding="utf-8"))
        for key in (raw.get("elements") or {}).keys():
            if str(key).strip():
                words.add(str(key).strip())
    return sorted(words)


async def synthesize_one(edge_tts_mod, word: str, dest: Path, sem: asyncio.Semaphore) -> tuple[str, bool, str]:
    """Synthesize a single word with retry and atomic write."""
    tmp = dest.with_suffix(".mp3.tmp")
    async with sem:
        for attempt in range(MAX_RETRIES + 1):
            try:
                communicate = edge_tts_mod.Communicate(word, voice=VOICE, rate=RATE)
                await communicate.save(str(tmp))
                if not tmp.exists() or tmp.stat().st_size == 0:
                    raise RuntimeError("Empty audio output")
                tmp.replace(dest)
                return word, True, ""
            except Exception as exc:
                if tmp.exists():
                    tmp.unlink(missing_ok=True)
                if attempt < MAX_RETRIES:
                    await asyncio.sleep(1.0)
                else:
                    return word, False, str(exc)
    return word, False, "Unknown error"


async def run_generation(words: list[str], audio_dir: Path, force: bool, dry_run: bool) -> int:
    pending = []
    skipped = 0
    for w in words:
        dest = audio_dir / word_to_filename(w)
        if not force and dest.exists() and dest.stat().st_size > 0:
            skipped += 1
        else:
            pending.append((w, dest))

    print(f"Total unique words: {len(words)} | Cached: {skipped} | To generate: {len(pending)}")
    if dry_run or not pending:
        return 0

    try:
        import edge_tts  # type: ignore
    except ImportError:
        print("[ERROR] Missing 'edge-tts'. Install via: pip install edge-tts")
        return 1

    audio_dir.mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(MAX_CONCURRENCY)
    tasks = [synthesize_one(edge_tts, w, dest, sem) for w, dest in pending]
    results = await asyncio.gather(*tasks)

    failures = [(w, err) for w, ok, err in results if not ok]
    ok_count = len(results) - len(failures)
    total_kb = sum(f.stat().st_size for f in audio_dir.glob("*.mp3")) / 1024
    print(f"[DONE] Generated {ok_count}/{len(pending)} audio files. Total audio size: {total_kb:.1f} KB")

    if failures:
        print(f"[FAIL] {len(failures)} file(s) failed:")
        for w, err in failures:
            print(f"  - {w} ({word_to_filename(w)}): {err}")
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate AI Mandarin MP3 audio for Hanzi Alchemy")
    parser.add_argument("--force", action="store_true", help="Re-generate all MP3 files even if cached")
    parser.add_argument("--dry-run", action="store_true", help="Report counts without downloading audio")
    args = parser.parse_args()

    root = Path(__file__).resolve().parent.parent
    words = collect_unique_words(root / "data")
    if not words:
        print("[ERROR] No words found in data/pack_*.json")
        return 1

    return asyncio.run(run_generation(words, root / "assets" / "audio", args.force, args.dry_run))


if __name__ == "__main__":
    sys.exit(main())

