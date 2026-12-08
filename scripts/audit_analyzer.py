#!/usr/bin/env python3
"""Analyze all data/pack_*.json files for schema, graph reachability, recipes, and icons."""

import json
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

CHECK_FIELDS = ("pinyin", "hanviet", "meaning", "icon", "structure")


def compute_reachable(base_elements: list[str], elements: dict) -> set[str]:
    """Return all element keys reachable from base_elements via forged recipes."""
    unlocked = {b for b in base_elements if b in elements}
    changed = True
    while changed:
        changed = False
        for char_key, item in elements.items():
            if char_key in unlocked or item.get("type") != "forged":
                continue
            recipe = item.get("recipe")
            if isinstance(recipe, list) and len(recipe) == 2:
                if recipe[0] in unlocked and recipe[1] in unlocked:
                    unlocked.add(char_key)
                    changed = True
    return unlocked


def analyze_pack(path: Path) -> dict:
    """Analyze a single pack JSON file and return structured items, stats, and warnings."""
    raw = json.loads(path.read_text(encoding="utf-8"))
    pack_id = raw.get("packId", path.stem.replace("pack_", ""))
    title = raw.get("title", pack_id)
    description = raw.get("description", "")
    base_elements = raw.get("baseElements") or []
    elements = raw.get("elements") or {}

    icon_counts = Counter(
        item.get("icon", "").strip()
        for item in elements.values()
        if isinstance(item.get("icon"), str) and item.get("icon", "").strip()
    )

    recipe_owners: dict[tuple[str, str], list[str]] = {}
    uses_map: dict[str, list[dict]] = {k: [] for k in elements}
    for char_key, item in elements.items():
        if item.get("type") == "forged":
            recipe = item.get("recipe")
            if isinstance(recipe, list) and len(recipe) == 2:
                a, b = recipe
                pair = tuple(sorted((a, b)))
                recipe_owners.setdefault(pair, []).append(char_key)
                if a in uses_map:
                    uses_map[a].append({
                        "char": char_key,
                        "meaning": item.get("meaning", ""),
                        "partner": b,
                        "partnerMeaning": elements.get(b, {}).get("meaning", "")
                    })
                if b in uses_map and b != a:
                    uses_map[b].append({
                        "char": char_key,
                        "meaning": item.get("meaning", ""),
                        "partner": a,
                        "partnerMeaning": elements.get(a, {}).get("meaning", "")
                    })

    reachable = compute_reachable(base_elements, elements)
    system_warnings: list[str] = []
    if not base_elements:
        system_warnings.append("Thiếu baseElements.")

    items: list[dict] = []
    warning_item_count = 0
    forged_count = 0

    for idx, (char_key, item) in enumerate(elements.items(), start=1):
        warnings: list[str] = []
        for field in CHECK_FIELDS:
            val = item.get(field)
            if not isinstance(val, str) or not val.strip():
                warnings.append(f"Thiếu trường '{field}'")

        icon = (item.get("icon") or "").strip()
        if icon and icon_counts[icon] > 1:
            warnings.append(f"Trùng icon '{icon}' ({icon_counts[icon]} từ)")

        item_type = item.get("type", "forged")
        recipe_list = item.get("recipe") if item_type == "forged" else []
        recipe_parts: list[dict] = []

        if item_type == "forged":
            forged_count += 1
            if not isinstance(recipe_list, list) or len(recipe_list) != 2:
                warnings.append("Công thức không hợp lệ (cần đúng 2 nguyên liệu)")
            else:
                a, b = recipe_list
                if a not in elements or b not in elements:
                    warnings.append(f"Nguyên liệu không tồn tại: {a} + {b}")
                pair = tuple(sorted((a, b)))
                if len(recipe_owners.get(pair, [])) > 1:
                    others = [x for x in recipe_owners[pair] if x != char_key]
                    warnings.append(f"Trùng công thức {a} + {b} với {', '.join(others)}")
                recipe_parts = [
                    {"char": a, "meaning": elements.get(a, {}).get("meaning", "?")},
                    {"char": b, "meaning": elements.get(b, {}).get("meaning", "?")}
                ]
            if char_key not in reachable:
                warnings.append("Không thể ghép tới từ baseElements (Unreachable)")

        if warnings:
            warning_item_count += 1

        items.append({
            "index": idx,
            "char": char_key,
            "pinyin": item.get("pinyin", ""),
            "hanviet": item.get("hanviet", ""),
            "meaning": item.get("meaning", ""),
            "icon": icon,
            "type": item_type,
            "tier": item.get("tier", 0),
            "structure": item.get("structure", ""),
            "recipe": recipe_parts,
            "evolutions": uses_map.get(char_key, []),
            "warnings": warnings,
        })

    if warning_item_count > 0:
        system_warnings.append(f"Có {warning_item_count} từ gắn cờ cảnh báo.")

    return {
        "packId": pack_id,
        "fileName": path.name,
        "title": title,
        "description": description,
        "baseElements": base_elements,
        "systemWarnings": system_warnings,
        "stats": {
            "total": len(items),
            "base": len(items) - forged_count,
            "forged": forged_count,
            "warnings": warning_item_count,
        },
        "items": items,
    }


def analyze_all_packs(data_dir: Path) -> dict:
    """Analyze all pack_*.json files in data_dir and return the full audit payload."""
    pack_files = sorted(data_dir.glob("pack_*.json"))
    packs = [analyze_pack(p) for p in pack_files]
    return {
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "summary": {
            "packCount": len(packs),
            "totalWords": sum(p["stats"]["total"] for p in packs),
            "totalWarnings": sum(p["stats"]["warnings"] for p in packs),
        },
        "packs": packs,
    }

