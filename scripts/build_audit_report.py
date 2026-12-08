#!/usr/bin/env python3
"""Generate standalone tools/audit-report.html and compact tools/audit-for-ai.md from data/pack_*.json."""

import json
import sys
from pathlib import Path

from audit_analyzer import analyze_all_packs


def md_cell(text: object) -> str:
    """Escape pipes and collapse newlines so Markdown tables stay single-line per row."""
    return " ".join(str(text or "").splitlines()).replace("|", "\\|").strip()


def build_ai_markdown(audit: dict) -> str:
    """Render a token-compact Markdown audit report for AI academic review."""
    s = audit["summary"]
    lines = [
        f"# Hanzi Alchemy — Báo cáo Thẩm định Từ vựng ({audit['generatedAt']})",
        f"Tổng quan: {s['packCount']} gói | {s['totalWords']} từ | {s['totalWarnings']} cảnh báo lỗi",
        ""
    ]

    for pack in audit["packs"]:
        st = pack["stats"]
        lines.append(f"## Gói: {pack['title']} ({pack['packId']}) — {st['total']} từ ({st['base']} gốc, {st['forged']} ghép)")
        lines.append(f"Nguyên tố gốc: {', '.join(pack['baseElements'])}")
        if pack["systemWarnings"]:
            lines.append(f"Cảnh báo hệ thống: {'; '.join(pack['systemWarnings'])}")
        lines.append("")
        lines.append("| ID | Chữ Hán | Pinyin | Nghĩa (Hán-Việt) | Mã Icon | Công thức tạo | Giải thích chiết tự |")
        lines.append("| :--- | :--- | :--- | :--- | :--- | :--- | :--- |")

        for item in pack["items"]:
            item_id = f"{pack['packId']}#{item['index']}"
            meaning_hv = f"{item['meaning']} ({item['hanviet']})"
            formula = (
                "Nguyên tố gốc"
                if item["type"] == "base"
                else " + ".join(f"{r['char']} ({r['meaning']})" for r in item["recipe"])
            )
            structure = item["structure"]
            if item["warnings"]:
                structure += f" [⚠️ {'; '.join(item['warnings'])}]"

            row = " | ".join([
                md_cell(item_id),
                md_cell(item["char"]),
                md_cell(item["pinyin"]),
                md_cell(meaning_hv),
                md_cell(item["icon"]),
                md_cell(formula),
                md_cell(structure),
            ])
            lines.append(f"| {row} |")
        lines.append("")

    return "\n".join(lines)


def collect_local_svgs(root: Path) -> dict[str, str]:
    """Read assets/icons/*.svg for inline embedding into standalone audit-report.html."""
    icons_dir = root / "assets" / "icons"
    if not icons_dir.is_dir():
        return {}
    return {
        f"./assets/icons/{svg_file.name}": svg_file.read_text(encoding="utf-8")
        for svg_file in sorted(icons_dir.glob("*.svg"))
    }


def build_html_report(audit: dict, templates_dir: Path, root: Path) -> str:
    """Assemble standalone tools/audit-report.html by inlining CSS, JSON data, local SVGs, and client JS."""
    html_tpl = (templates_dir / "audit_template.html").read_text(encoding="utf-8")
    css_text = (templates_dir / "audit_styles.css").read_text(encoding="utf-8")
    utils_js = (templates_dir / "audit_utils.js").read_text(encoding="utf-8")
    vision_js = (templates_dir / "audit_vision.js").read_text(encoding="utf-8")
    client_js = (templates_dir / "audit_client.js").read_text(encoding="utf-8")
    js_text = f"{utils_js}\n{vision_js}\n{client_js}"

    # Prevent closing </script> inside embedded JSON
    safe_json = json.dumps(audit, ensure_ascii=False).replace("</", "<\\/")
    safe_svgs = json.dumps(collect_local_svgs(root), ensure_ascii=False).replace("</", "<\\/")

    return (
        html_tpl
        .replace("{{STYLES}}", css_text)
        .replace("{{AUDIT_DATA_JSON}}", safe_json)
        .replace("{{LOCAL_SVG_MAP_JSON}}", safe_svgs)
        .replace("{{SCRIPT}}", js_text)
    )


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    data_dir = root / "data"
    templates_dir = root / "scripts" / "templates"
    tools_dir = root / "tools"
    tools_dir.mkdir(parents=True, exist_ok=True)

    audit = analyze_all_packs(data_dir)
    if audit["summary"]["packCount"] == 0:
        print("ERROR: No data/pack_*.json files found.")
        return 1

    html_out = tools_dir / "audit-report.html"
    md_out = tools_dir / "audit-for-ai.md"

    html_out.write_text(build_html_report(audit, templates_dir, root), encoding="utf-8")
    md_out.write_text(build_ai_markdown(audit), encoding="utf-8")

    s = audit["summary"]
    print(f"[OK] {html_out} ({s['packCount']} packs, {s['totalWords']} words, {s['totalWarnings']} warnings)")
    print(f"[OK] {md_out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
