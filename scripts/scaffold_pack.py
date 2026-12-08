#!/usr/bin/env python3
"""Scaffold a draft data/pack_<id>.json from a minimal recipe draft + scripts/ref/makemeahanzi.txt."""

import argparse
import json
import sys
from pathlib import Path

from ref_loader import (
    MMAH_FILE,
    extract_etymology_ref,
    load_makemeahanzi,
    suggest_pinyin,
)


def build_scaffold_from_draft(draft: dict, mmah_map: dict[str, dict]) -> dict:
    """Convert a minimal draft JSON into a scaffold pack with pinyin & _etymology_ref."""
    pack_id = str(draft.get("packId", "")).strip()
    title = str(draft.get("title", "")).strip()
    description = str(draft.get("description", "")).strip()
    base_elements = draft.get("baseElements") or []
    raw_items = draft.get("items") or []

    if not pack_id or not title or not base_elements or not raw_items:
        raise ValueError("Draft JSON requires packId, title, baseElements, and items.")

    base_set = set(base_elements)
    elements: dict[str, dict] = {}

    for entry in raw_items:
        char = str(entry.get("char", "")).strip()
        meaning = str(entry.get("meaning", "")).strip()
        if not char or not meaning:
            raise ValueError(f"Each item must include non-empty 'char' and 'meaning': {entry}")

        is_base = char in base_set or entry.get("type") == "base"
        tier = 0 if is_base else int(entry.get("tier") or 1)
        pinyin = str(entry.get("pinyin") or suggest_pinyin(char, mmah_map)).strip()

        item_obj: dict = {
            "char": char,
            "pinyin": pinyin,
            "hanviet": str(entry.get("hanviet") or "TODO_HANVIET").strip(),
            "meaning": meaning,
            "icon": str(entry.get("icon") or "TODO_ICON").strip(),
            "type": "base" if is_base else "forged",
            "tier": tier,
        }
        if not is_base:
            recipe = entry.get("recipe")
            if not isinstance(recipe, list) or len(recipe) != 2:
                raise ValueError(f"Forged item '{char}' must define a 2-element 'recipe'.")
            item_obj["recipe"] = recipe

        item_obj["structure"] = "TODO: Viết giải thích tiếng Việt dựa trên _etymology_ref (cấm bịa bộ thủ)."
        item_obj["_etymology_ref"] = extract_etymology_ref(char, mmah_map)
        elements[char] = item_obj

    tier_labels = draft.get("tierLabels") or {
        "1": "Tầng 1 (Cơ bản)",
        "2": "Tầng 2 (Mở rộng)",
        "3": "Tầng 3 (Nâng cao)",
    }

    return {
        "packId": pack_id,
        "title": title,
        "description": description or f"Gói chủ đề {title} (HSK 1-2).",
        "baseElements": base_elements,
        "tierLabels": tier_labels,
        "elements": elements,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Scaffold a pack JSON with Make Me a Hanzi refs")
    parser.add_argument("--draft", required=True, help="Path to minimal draft JSON file")
    parser.add_argument("--out", default="", help="Output path (defaults to data/pack_<packId>.json)")
    parser.add_argument("--allow-offline", action="store_true", help="Proceed even if scripts/ref/makemeahanzi.txt is missing")
    args = parser.parse_args()

    if not MMAH_FILE.exists() and not args.allow_offline:
        print(f"[ERROR] Missing {MMAH_FILE}. Run 'python scripts/fetch_refs.py' first (or pass --allow-offline).")
        return 1

    mmah_map = load_makemeahanzi(MMAH_FILE)
    draft_path = Path(args.draft)
    if not draft_path.exists():
        print(f"[ERROR] Draft file not found: {draft_path}")
        return 1

    try:
        draft = json.loads(draft_path.read_text(encoding="utf-8"))
        pack = build_scaffold_from_draft(draft, mmah_map)
    except Exception as exc:
        print(f"[ERROR] {exc}")
        return 1

    root = Path(__file__).resolve().parent.parent
    out_path = Path(args.out) if args.out else (root / "data" / f"pack_{pack['packId']}.json")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(pack, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[OK] Scaffolded {out_path} ({len(pack['elements'])} elements)")
    print("Next: Fill hanviet, valid fluent-emoji-flat icon, Vietnamese structure from _etymology_ref, then remove all '_' temp keys.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

