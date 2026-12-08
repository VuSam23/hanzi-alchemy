#!/usr/bin/env python3
"""Enrich data/pack_*.json with radicals and curated HSK-friendly phonetic cues from makemeahanzi.txt."""

import json
import pathlib
import unicodedata

ROOT = pathlib.Path(__file__).resolve().parent.parent
MMAH_FILE = ROOT / "scripts" / "ref" / "makemeahanzi.txt"
DATA_DIR = ROOT / "data"

IDS_OPS = set("⿰⿱⿲⿳⿴⿵⿶⿷⿸⿹⿺⿻？")
SKIP_STROKES = set("一丨丿丶乙？")
OBSCURE_PHONETICS = set("匸乚彐丬豕咼呙昜畐执乞曷束勿延羔少且不工十")

INITIAL_GROUPS = {
    "b": "bp", "p": "bp", "d": "dt", "t": "dt", "g": "gkh", "k": "gkh", "h": "gkh",
    "j": "jqx", "q": "jqx", "x": "jqx", "zh": "zcs", "ch": "zcs", "sh": "zcs",
    "z": "zcs", "c": "zcs", "s": "zcs", "m": "m", "n": "nl", "l": "nl",
    "f": "f", "w": "w", "y": "y", "r": "r",
}


def strip_tones(py: str) -> str:
    nfd = unicodedata.normalize("NFD", py.lower().strip())
    return "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn").replace("ü", "u")


def split_syllable(py: str) -> tuple[str, str]:
    s = strip_tones(py)
    for ini in ("zh", "ch", "sh"):
        if s.startswith(ini):
            return ini, s[2:]
    if s and s[0] in INITIAL_GROUPS:
        return s[0], s[1:]
    return "", s


def is_helpful_phonetic(char_py: str, ph_char: str, ph_py: str) -> bool:
    if not ph_char or ph_char in OBSCURE_PHONETICS or not ph_py:
        return False
    ini_a, fin_a = split_syllable(char_py)
    ini_b, fin_b = split_syllable(ph_py)
    if fin_a == fin_b or (len(fin_a) >= 2 and len(fin_b) >= 2 and fin_a[-2:] == fin_b[-2:]):
        return True
    if ini_a and ini_b and INITIAL_GROUPS.get(ini_a) == INITIAL_GROUPS.get(ini_b):
        return True
    return False


def load_mmah() -> dict[str, dict]:
    mapping: dict[str, dict] = {}
    for line in MMAH_FILE.read_text(encoding="utf-8").splitlines():
        if line.strip():
            obj = json.loads(line)
            mapping[obj["character"]] = obj
    return mapping


def extract_radicals(word: str, mmah: dict[str, dict]) -> list[str]:
    result: list[str] = []
    for ch in word:
        obj = mmah.get(ch)
        if not obj:
            continue
        rad = obj.get("radical") or ""
        dec = obj.get("decomposition") or ""
        parts = [c for c in dec if c not in IDS_OPS and c not in SKIP_STROKES]
        candidates = ([rad] if rad and rad not in SKIP_STROKES else []) if len(word) > 1 else (parts or ([rad] if rad else []))
        if len(word) > 1:
            for c in parts:
                if c not in candidates and len(candidates) < 4:
                    candidates.append(c)
        for c in candidates:
            if c not in result:
                result.append(c)
    return result


def extract_phonetic(word: str, mmah: dict[str, dict]) -> str | None:
    cues: list[str] = []
    for ch in word:
        obj = mmah.get(ch)
        if not obj:
            continue
        ety = obj.get("etymology") or {}
        if ety.get("type") != "pictophonetic" or not ety.get("phonetic"):
            continue
        ph = ety["phonetic"]
        ph_py = (mmah.get(ph, {}).get("pinyin") or [""])[0]
        ch_py = (obj.get("pinyin") or [""])[0]
        if is_helpful_phonetic(ch_py, ph, ph_py):
            cue = f"{ph} {ph_py}"
            if cue not in cues:
                cues.append(cue)
    return " / ".join(cues) if cues else None


def main() -> int:
    if not MMAH_FILE.is_file():
        print(f"[ERROR] Missing {MMAH_FILE}. Run 'python scripts/fetch_refs.py' first.")
        return 1
    mmah = load_mmah()
    total_phonetic = 0
    for pack_path in sorted(DATA_DIR.glob("pack_*.json")):
        data = json.loads(pack_path.read_text(encoding="utf-8"))
        pack_ph = 0
        for key, item in (data.get("elements") or {}).items():
            item["radicals"] = extract_radicals(key, mmah)
            ph = extract_phonetic(key, mmah)
            item["phonetic"] = ph
            if ph:
                pack_ph += 1
        total_phonetic += pack_ph
        pack_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"[OK] {pack_path.name}: {len(data['elements'])} elements enriched ({pack_ph} with phonetic)")
    print(f"Total entries with curated phonetic cue: {total_phonetic}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

