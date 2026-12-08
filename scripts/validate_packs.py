#!/usr/bin/env python3
"""Validate all data/pack_*.json files for schema, recipes, icons, BFS reachability, and cross-pack refs."""

import argparse
import json
import pathlib
import sys

from ref_loader import (
    ICONS_FILE,
    ICON_WHITELIST,
    MMAH_FILE,
    check_pinyin_match,
    load_makemeahanzi,
    load_valid_icons,
)

REQUIRED_PACK_KEYS = ("packId", "title", "description", "baseElements", "elements")
REQUIRED_ELEMENT_KEYS = ("char", "pinyin", "hanviet", "meaning", "icon", "type", "tier", "structure")
ROOT_DIR = pathlib.Path(__file__).resolve().parent.parent


def validate_pack(path: pathlib.Path, valid_icons: set[str], mmah_map: dict[str, dict]) -> dict:
    """Validate a single pack JSON file and return errors, warnings, recipes, and metadata."""
    errors: list[str] = []
    warnings: list[str] = []
    pack_recipes: dict[tuple[str, str], str] = {}

    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        return {"errors": [f"{path.name}: Invalid JSON ({exc})"], "warnings": [], "recipes": {}, "packId": path.stem, "total": 0}

    for k in data:
        if str(k).startswith("_"):
            errors.append(f"{path.name}: Temporary top-level key '{k}' is forbidden")

    for key in REQUIRED_PACK_KEYS:
        if key not in data:
            errors.append(f"{path.name}: Missing top-level key '{key}'")

    elements = data.get("elements")
    base_elements = data.get("baseElements")
    if not isinstance(elements, dict) or not isinstance(base_elements, list):
        errors.append(f"{path.name}: 'elements' must be object and 'baseElements' must be list")
        return {"errors": errors, "warnings": warnings, "recipes": {}, "packId": data.get("packId", path.stem), "total": 0}

    if len(base_elements) == 0:
        errors.append(f"{path.name}: 'baseElements' cannot be empty")

    for base in base_elements:
        if base not in elements:
            errors.append(f"{path.name}: Base element '{base}' missing from elements")
        elif elements[base].get("type") != "base":
            errors.append(f"{path.name}: Base element '{base}' must have type='base'")

    icon_map: dict[str, str] = {}
    for char_key, item in elements.items():
        if not isinstance(item, dict):
            errors.append(f"{path.name}: Element '{char_key}' must be an object")
            continue

        for sub_key in item:
            if str(sub_key).startswith("_"):
                errors.append(f"{path.name}: Element '{char_key}' still has temp key '{sub_key}'")

        for field in REQUIRED_ELEMENT_KEYS:
            val = item.get(field)
            if val is None or (isinstance(val, str) and not val.strip()):
                errors.append(f"{path.name}: Element '{char_key}' missing '{field}'")
            elif isinstance(val, str) and val.strip().upper().startswith("TODO"):
                errors.append(f"{path.name}: Element '{char_key}' has unfinished '{field}' ({val})")

        if item.get("char") != char_key:
            errors.append(f"{path.name}: Key '{char_key}' != item.char '{item.get('char')}'")

        if "hsk" in item:
            hsk_val = item.get("hsk")
            if isinstance(hsk_val, bool) or not isinstance(hsk_val, int) or hsk_val not in (1, 2, 3, 4, 5, 6):
                errors.append(f"{path.name}: Element '{char_key}' has invalid optional 'hsk' ({hsk_val!r})")
        if "radicals" in item:
            rads = item.get("radicals")
            if not isinstance(rads, list) or not all(isinstance(r, str) and r.strip() for r in rads):
                errors.append(f"{path.name}: Element '{char_key}' has invalid optional 'radicals'")
        if "phonetic" in item and item.get("phonetic") is not None:
            if not isinstance(item.get("phonetic"), str) or not item.get("phonetic").strip():
                errors.append(f"{path.name}: Element '{char_key}' has invalid optional 'phonetic'")
        ex = item.get("example")
        if not isinstance(ex, dict) or not isinstance(ex.get("zh"), str) or not isinstance(ex.get("vi"), str) or not ex["zh"].strip() or not ex["vi"].strip() or char_key not in ex["zh"]:
            errors.append(f"{path.name}: Element '{char_key}' must have valid 'example' containing char")
        if "pinyinAlt" in item:
            alts = item.get("pinyinAlt")
            if not isinstance(alts, list) or not all(isinstance(a, dict) and isinstance(a.get("py"), str) and a["py"].strip() and isinstance(a.get("meaning"), str) and a["meaning"].strip() for a in alts):
                errors.append(f"{path.name}: Element '{char_key}' has invalid optional 'pinyinAlt'")

        icon = (item.get("icon") or "").strip()
        if icon:
            if icon in icon_map:
                errors.append(f"{path.name}: Duplicate icon '{icon}' on '{char_key}' and '{icon_map[icon]}'")
            else:
                icon_map[icon] = char_key
            if icon.startswith("./assets/icons/") and icon.endswith(".svg"):
                svg_path = ROOT_DIR / icon[2:]
                if not svg_path.is_file():
                    errors.append(f"{path.name}: Missing local SVG icon '{icon}' on '{char_key}'")
            elif ":" not in icon:
                errors.append(f"{path.name}: Icon '{icon}' on '{char_key}' must use '<prefix>:<name>'")
            else:
                prefix = icon.split(":", 1)[0]
                if prefix not in ICON_WHITELIST:
                    errors.append(
                        f"{path.name}: Disallowed icon prefix '{prefix}' on '{char_key}' (allowed: {ICON_WHITELIST})"
                    )
                elif valid_icons and icon not in valid_icons:
                    errors.append(f"{path.name}: Unknown icon '{icon}' on '{char_key}' (not in valid_icons.json)")

        if mmah_map and isinstance(item.get("pinyin"), str):
            matched, cands = check_pinyin_match(char_key, item["pinyin"], mmah_map)
            if not matched:
                warnings.append(
                    f"{path.name}: Pinyin '{char_key}'='{item['pinyin']}' differs from makemeahanzi {cands}"
                )

        if item.get("type") == "forged":
            recipe = item.get("recipe")
            if not isinstance(recipe, list) or len(recipe) != 2:
                errors.append(f"{path.name}: Forged '{char_key}' must have 2-item recipe")
                continue
            a, b = recipe
            if a not in elements or b not in elements:
                errors.append(f"{path.name}: Recipe {recipe} for '{char_key}' references unknown char")
                continue
            pair = tuple(sorted((a, b)))
            if pair in pack_recipes:
                errors.append(f"{path.name}: Duplicate recipe {pair} for '{char_key}' and '{pack_recipes[pair]}'")
            else:
                pack_recipes[pair] = char_key

    unlocked = {b for b in base_elements if b in elements}
    changed = True
    while changed:
        changed = False
        for char_key, item in elements.items():
            if char_key in unlocked or item.get("type") != "forged":
                continue
            recipe = item.get("recipe")
            if isinstance(recipe, list) and len(recipe) == 2 and recipe[0] in unlocked and recipe[1] in unlocked:
                unlocked.add(char_key)
                changed = True

    unreachable = [k for k in elements if k not in unlocked]
    if unreachable:
        errors.append(f"{path.name}: Unreachable elements from baseElements: {unreachable}")

    return {
        "errors": errors,
        "warnings": warnings,
        "recipes": pack_recipes,
        "packId": data.get("packId", path.stem),
        "total": len(elements),
    }


def check_cross_pack_recipes(results: list[tuple[str, dict]]) -> list[str]:
    """Return [WARN] strings for identical A+B pairs yielding different results across packs."""
    seen: dict[tuple[str, str], list[tuple[str, str]]] = {}
    for fname, res in results:
        for pair, result_char in res["recipes"].items():
            seen.setdefault(pair, []).append((fname, result_char))

    warnings: list[str] = []
    for pair, occurrences in sorted(seen.items()):
        distinct = {res_char for _, res_char in occurrences}
        if len(distinct) > 1:
            detail = ", ".join(f"{fname}->{res}" for fname, res in occurrences)
            warnings.append(f"Cross-pack recipe {pair[0]} + {pair[1]} differs: {detail}")
    return warnings


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate Hanzi Alchemy data/pack_*.json")
    parser.add_argument("--strict-refs", action="store_true", help="Fail if scripts/ref/ files are missing")
    args = parser.parse_args()

    data_dir = pathlib.Path(__file__).resolve().parent.parent / "data"
    pack_files = sorted(data_dir.glob("pack_*.json"))
    if not pack_files:
        print("ERROR: No data/pack_*.json files found.")
        return 1

    valid_icons = load_valid_icons(ICONS_FILE)
    mmah_map = load_makemeahanzi(MMAH_FILE)
    missing_refs = [p.name for p, ok in ((ICONS_FILE, bool(valid_icons)), (MMAH_FILE, bool(mmah_map))) if not ok]
    if missing_refs:
        msg = f"Missing reference files ({', '.join(missing_refs)}) — run 'python scripts/fetch_refs.py'."
        if args.strict_refs:
            print(f"[FAIL] {msg}")
            return 1
        print(f"[WARN] {msg}")

    all_errors: list[str] = []
    all_warnings: list[str] = []
    per_pack: list[tuple[str, dict]] = []

    for pf in pack_files:
        res = validate_pack(pf, valid_icons, mmah_map)
        per_pack.append((pf.name, res))
        all_warnings.extend(res["warnings"])
        if res["errors"]:
            all_errors.extend(res["errors"])
            print(f"[FAIL] {pf.name}: {len(res['errors'])} error(s)")
            for e in res["errors"]:
                print(f"  - {e}")
        else:
            print(f"[PASS] {pf.name} (packId={res['packId']}, total={res['total']}, warnings={len(res['warnings'])})")

    cross_warns = check_cross_pack_recipes(per_pack)
    all_warnings.extend(cross_warns)

    if all_warnings:
        print(f"\n[WARNINGS] {len(all_warnings)} warning(s) for review:")
        for w in all_warnings:
            print(f"  * {w}")

    return 1 if all_errors else 0


if __name__ == "__main__":
    sys.exit(main())
