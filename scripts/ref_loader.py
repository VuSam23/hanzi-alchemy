#!/usr/bin/env python3
"""Shared loader and helpers for scripts/ref/ (makemeahanzi.txt & valid_icons.json)."""

import itertools
import json
from pathlib import Path

REF_DIR = Path(__file__).resolve().parent / "ref"
MMAH_FILE = REF_DIR / "makemeahanzi.txt"
ICONS_FILE = REF_DIR / "valid_icons.json"
ICON_WHITELIST = (
    "fluent-emoji-flat",
    "flat-color-icons",
    "fluent-color",
    "icon-park",
)


def load_makemeahanzi(path: Path = MMAH_FILE) -> dict[str, dict]:
    """Load Make Me a Hanzi dictionary.txt (JSONL) keyed by character."""
    if not path.exists():
        return {}
    mapping: dict[str, dict] = {}
    with path.open("r", encoding="utf-8") as fh:
        for line in fh:
            raw = line.strip()
            if not raw:
                continue
            try:
                obj = json.loads(raw)
            except json.JSONDecodeError:
                continue
            ch = obj.get("character")
            if ch:
                mapping[ch] = {
                    "pinyin": [str(p).strip() for p in (obj.get("pinyin") or []) if str(p).strip()],
                    "radical": obj.get("radical", ""),
                    "decomposition": obj.get("decomposition", ""),
                    "etymology": obj.get("etymology") or {},
                    "definition": obj.get("definition", ""),
                }
    return mapping


def load_valid_icons(path: Path = ICONS_FILE) -> set[str]:
    """Load full 'prefix:icon-name' entries from scripts/ref/valid_icons.json."""
    if not path.exists():
        return set()
    data = json.loads(path.read_text(encoding="utf-8"))
    result: set[str] = set()
    if isinstance(data, dict) and isinstance(data.get("byPrefix"), dict):
        for prefix, names in data["byPrefix"].items():
            if isinstance(names, list):
                for name in names:
                    result.add(f"{prefix}:{str(name).strip()}")
        if result:
            return result
    if isinstance(data, dict) and isinstance(data.get("icons"), list):
        prefix = str(data.get("prefix") or "fluent-emoji-flat").strip()
        for raw_name in data["icons"]:
            s = str(raw_name).strip()
            if s:
                result.add(s if ":" in s else f"{prefix}:{s}")
    return result


def suggest_pinyin(word: str, mmah_map: dict[str, dict]) -> str:
    """Suggest tone-marked pinyin using pypinyin (if installed) or makemeahanzi.txt."""
    try:
        from pypinyin import pinyin as py_pinyin, Style  # type: ignore

        syllables = py_pinyin(word, style=Style.TONE, heteronym=False)
        joined = "".join(item[0] for item in syllables if item)
        if joined:
            return joined
    except ImportError:
        pass

    parts: list[str] = []
    for ch in word:
        cands = mmah_map.get(ch, {}).get("pinyin") or []
        parts.append(cands[0] if cands else "?")
    joined = "".join(parts)
    return "TODO_PINYIN" if "?" in joined or not joined else joined


def extract_etymology_ref(word: str, mmah_map: dict[str, dict]) -> list[dict]:
    """Return raw radical, decomposition, and etymology per character from makemeahanzi."""
    refs: list[dict] = []
    for ch in word:
        info = mmah_map.get(ch)
        if not info:
            refs.append({"char": ch, "found": False})
            continue
        refs.append({
            "char": ch,
            "pinyin": info["pinyin"],
            "radical": info["radical"],
            "decomposition": info["decomposition"],
            "etymology": info["etymology"],
            "definition": info["definition"],
        })
    return refs


def normalize_pinyin(text: str) -> str:
    """Normalize pinyin by lowercasing and removing spaces/apostrophes."""
    return "".join(ch for ch in text.lower().strip() if ch not in (" ", "'", "’", "-"))


def check_pinyin_match(word: str, pack_pinyin: str, mmah_map: dict[str, dict]) -> tuple[bool, list[str]]:
    """Compare pack_pinyin against makemeahanzi candidates."""
    if not mmah_map or not pack_pinyin:
        return True, []

    per_char: list[list[str]] = []
    for ch in word:
        cands = mmah_map.get(ch, {}).get("pinyin") or []
        if not cands:
            return True, []
        per_char.append(cands)

    combos = ["".join(p) for p in itertools.islice(itertools.product(*per_char), 64)]
    norm_target = normalize_pinyin(pack_pinyin)
    matched = any(normalize_pinyin(c) == norm_target for c in combos)
    return matched, combos[:6]
