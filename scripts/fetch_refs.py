#!/usr/bin/env python3
"""Download ground-truth references into scripts/ref/ (makemeahanzi.txt & multi-set valid_icons.json)."""

import argparse
import json
import shutil
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from ref_loader import ICONS_FILE, ICON_WHITELIST, MMAH_FILE, REF_DIR

MMAH_URL = "https://raw.githubusercontent.com/skishore/makemeahanzi/master/dictionary.txt"
ICONIFY_URL_TPL = "https://api.iconify.design/collection?prefix={prefix}"
JSDELIVR_URL_TPL = "https://cdn.jsdelivr.net/npm/@iconify-json/{prefix}/icons.json"


def fetch_bytes(url: str, timeout: int = 45) -> bytes:
    """Fetch URL with User-Agent."""
    req = urllib.request.Request(url, headers={"User-Agent": "HanziAlchemy-RefFetcher/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def atomic_write_text(dest: Path, content: str) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".tmp")
    tmp.write_text(content, encoding="utf-8")
    tmp.replace(dest)


def fetch_makemeahanzi(root: Path, force: bool = False) -> int:
    """Populate scripts/ref/makemeahanzi.txt (reuses local cache in data/raw/ if present)."""
    if MMAH_FILE.exists() and not force:
        count = sum(1 for ln in MMAH_FILE.read_text(encoding="utf-8").splitlines() if ln.strip())
        print(f"[SKIP] {MMAH_FILE.name} already exists ({count} entries). Use --force to re-download.")
        return count

    local_cache = root / "data" / "raw" / "makemeahanzi_dictionary.txt"
    if local_cache.exists() and not force:
        REF_DIR.mkdir(parents=True, exist_ok=True)
        shutil.copy2(local_cache, MMAH_FILE)
        count = sum(1 for ln in MMAH_FILE.read_text(encoding="utf-8").splitlines() if ln.strip())
        print(f"[COPY] Reused {local_cache} -> {MMAH_FILE} ({count} entries)")
        return count

    print(f"Downloading {MMAH_URL} ...")
    text = fetch_bytes(MMAH_URL).decode("utf-8")
    valid_lines = [ln for ln in text.splitlines() if ln.strip()]
    if len(valid_lines) < 5000:
        raise RuntimeError(f"Unexpected small dictionary.txt ({len(valid_lines)} lines)")
    json.loads(valid_lines[0])
    atomic_write_text(MMAH_FILE, "\n".join(valid_lines) + "\n")
    print(f"[OK] Saved {MMAH_FILE} ({len(valid_lines)} entries)")
    return len(valid_lines)


def fetch_prefix_icons(prefix: str) -> list[str]:
    """Fetch icon names from Iconify API, falling back to jsDelivr @iconify-json on 429/error."""
    icon_set: set[str] = set()
    try:
        raw = json.loads(fetch_bytes(ICONIFY_URL_TPL.format(prefix=prefix), timeout=15).decode("utf-8"))
        for name in raw.get("uncategorized") or []:
            icon_set.add(str(name).strip())
        for cat_icons in (raw.get("categories") or {}).values():
            if isinstance(cat_icons, list):
                for name in cat_icons:
                    icon_set.add(str(name).strip())
    except Exception as exc:
        print(f"  [FALLBACK jsDelivr] {prefix} ({exc})")
        raw = json.loads(fetch_bytes(JSDELIVR_URL_TPL.format(prefix=prefix), timeout=25).decode("utf-8"))
        for name in (raw.get("icons") or {}).keys():
            icon_set.add(str(name).strip())
        for name in (raw.get("aliases") or {}).keys():
            icon_set.add(str(name).strip())
    return sorted(n for n in icon_set if n)


def fetch_valid_icons(force: bool = False) -> int:
    """Fetch all 4 whitelisted Iconify collections; writes file ONLY if all 4 succeed."""
    if ICONS_FILE.exists() and not force:
        existing = json.loads(ICONS_FILE.read_text(encoding="utf-8"))
        by_prefix = existing.get("byPrefix") or {}
        if all(p in by_prefix and len(by_prefix[p]) > 0 for p in ICON_WHITELIST):
            print(f"[SKIP] {ICONS_FILE.name} already has all 4 sets ({existing.get('total', 0)} icons).")
            return int(existing.get("total", 0))

    by_prefix: dict[str, list[str]] = {}
    all_full_names: list[str] = []

    for idx, prefix in enumerate(ICON_WHITELIST):
        if idx > 0:
            time.sleep(0.5)
        sorted_names = fetch_prefix_icons(prefix)
        if len(sorted_names) < 50:
            raise RuntimeError(f"Collection '{prefix}' returned too few icons ({len(sorted_names)})")

        by_prefix[prefix] = sorted_names
        all_full_names.extend(f"{prefix}:{n}" for n in sorted_names)
        print(f"  + {prefix}: {len(sorted_names)} icons")

    payload = {
        "whitelist": list(ICON_WHITELIST),
        "total": len(all_full_names),
        "byPrefix": by_prefix,
        "icons": all_full_names,
    }
    atomic_write_text(ICONS_FILE, json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
    print(f"[OK] Saved {ICONS_FILE} ({len(all_full_names)} total icons across 4 sets)")
    return len(all_full_names)


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch Make Me a Hanzi & 4-set Iconify refs")
    parser.add_argument("--force", action="store_true", help="Re-download even if ref files already exist")
    args = parser.parse_args()

    root = Path(__file__).resolve().parent.parent
    try:
        fetch_makemeahanzi(root, force=args.force)
        fetch_valid_icons(force=args.force)
    except Exception as exc:
        print(f"[ERROR] Failed to fetch reference files (existing cache preserved): {exc}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
