#!/usr/bin/env python3
"""
build_vocab_pool.py — Tự động tải & ghép chéo dữ liệu mở (HSK + Unihan + Make Me a Hanzi)
để tạo kho từ vựng chuẩn (Pinyin, Hán-Việt, Chiết tự) và sinh khung pack_*.json cho Hanzi Alchemy.

Không cần cài thêm thư viện ngoài (chỉ dùng Python Standard Library).

Cách dùng:
  1. Tạo kho từ vựng HSK 1-2 (tự tải & cache dữ liệu gốc vào data/raw/):
     python scripts/build_vocab_pool.py --hsk new-1,new-2 --out data/vocab_pool_hsk12.json

  2. Sinh khung pack mới từ danh sách từ (đã điền sẵn pinyin, hanviet, chiết tự):
     python scripts/build_vocab_pool.py --scaffold-pack travel --title "Du Lịch & Di Chuyển" --words "车,水,人,路,火车,飞机,船,票,地图,酒店"
"""

import argparse
import io
import json
import sys
import urllib.request
import zipfile
from pathlib import Path

URLS = {
    "hsk": "https://raw.githubusercontent.com/drkameleon/complete-hsk-vocabulary/main/complete.min.json",
    "makemeahanzi": "https://raw.githubusercontent.com/skishore/makemeahanzi/master/dictionary.txt",
    "unihan_zip": "https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip",
}

IDS_LABELS = {
    "⿰": "ghép Trái–Phải",
    "⿱": "ghép Trên–Dưới",
    "⿲": "ghép 3 phần ngang",
    "⿳": "ghép 3 phần dọc",
    "⿴": "bao quanh toàn bộ",
    "⿵": "bao trên–trái–phải",
    "⿶": "bao dưới–trái–phải",
    "⿷": "bao trái–trên–dưới",
    "⿸": "bao góc trên–trái",
    "⿹": "bao góc trên–phải",
    "⿺": "bao góc dưới–trái",
    "⿻": "lồng nét vào nhau",
}


def download_file(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    print(f"⬇️  Đang tải {url} ...")
    req = urllib.request.Request(url, headers={"User-Agent": "HanziAlchemy-Builder/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        dest.write_bytes(resp.read())
    print(f"✅ Đã lưu: {dest}")


def ensure_raw_datasets(raw_dir: Path, offline: bool = False) -> dict:
    raw_dir.mkdir(parents=True, exist_ok=True)
    files = {
        "hsk": raw_dir / "complete.min.json",
        "makemeahanzi": raw_dir / "makemeahanzi_dictionary.txt",
        "unihan_readings": raw_dir / "Unihan_Readings.txt",
    }

    if not files["hsk"].exists():
        if offline:
            raise FileNotFoundError(f"Thiếu file offline: {files['hsk']}")
        download_file(URLS["hsk"], files["hsk"])

    if not files["makemeahanzi"].exists():
        if offline:
            raise FileNotFoundError(f"Thiếu file offline: {files['makemeahanzi']}")
        download_file(URLS["makemeahanzi"], files["makemeahanzi"])

    if not files["unihan_readings"].exists():
        if offline:
            raise FileNotFoundError(f"Thiếu file offline: {files['unihan_readings']}")
        zip_path = raw_dir / "Unihan.zip"
        download_file(URLS["unihan_zip"], zip_path)
        with zipfile.ZipFile(zip_path, "r") as zf:
            with zf.open("Unihan_Readings.txt") as src:
                files["unihan_readings"].write_bytes(src.read())
        zip_path.unlink(missing_ok=True)
        print(f"✅ Đã giải nén: {files['unihan_readings']}")

    return files


def load_unihan_vietnamese(filepath: Path) -> dict:
    """Đọc bảng âm Hán-Việt (kVietnamese) từ Unihan_Readings.txt."""
    hv_map = {}
    with filepath.open("r", encoding="utf-8") as f:
        for line in f:
            if not line or line.startswith("#"):
                continue
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 3 or parts[1] != "kVietnamese":
                continue
            codepoint = parts[0]  # e.g. U+706B
            try:
                ch = chr(int(codepoint[2:], 16))
            except ValueError:
                continue
            # Lấy âm đọc đầu tiên làm mặc định (bỏ các biến thể phụ sau dấu cách)
            readings = parts[2].strip().split()
            if readings:
                hv_map[ch] = readings[0].lower()
    return hv_map


def load_makemeahanzi(filepath: Path) -> dict:
    """Đọc cấu tạo chữ, bộ thủ và chiết tự từ Make Me a Hanzi (JSONL)."""
    mmah = {}
    with filepath.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                obj = json.loads(line)
            except json.JSONDecodeError:
                continue
            ch = obj.get("character")
            if ch:
                mmah[ch] = {
                    "radical": obj.get("radical", ""),
                    "decomposition": obj.get("decomposition", ""),
                    "etymology": obj.get("etymology") or {},
                    "definition": obj.get("definition", ""),
                }
    return mmah


def format_hanviet(word: str, hv_map: dict) -> str:
    """Ghép âm Hán-Việt cho từ 1 hoặc nhiều chữ (viết hoa chữ cái đầu)."""
    syllables = [hv_map.get(ch, "?") for ch in word]
    joined = " ".join(syllables).strip()
    if not joined:
        return ""
    return joined[0].upper() + joined[1:]


def format_structure_hint(word: str, mmah_map: dict) -> str:
    """Tạo gợi ý cấu tạo chữ tự động từ bộ thủ & IDS decomposition của Make Me a Hanzi."""
    notes = []
    for ch in word:
        info = mmah_map.get(ch)
        if not info:
            continue
        rad = info.get("radical", "")
        decomp = info.get("decomposition", "")
        etym = info.get("etymology", {})
        parts = []
        if rad:
            parts.append(f"bộ {rad}")
        if decomp and decomp != "？":
            layout = IDS_LABELS.get(decomp[0], "")
            comps = decomp[1:] if layout else decomp
            if layout:
                parts.append(f"{layout} ({comps})")
            else:
                parts.append(f"cấu tạo {comps}")
        if etym.get("hint"):
            parts.append(f"gợi ý gốc: {etym['hint']}")
        if parts:
            notes.append(f"{ch}: " + ", ".join(parts))
    return " | ".join(notes) if notes else "Cần bổ sung giải thích cấu tạo chữ."


def parse_hsk_entries(filepath: Path, target_levels: set) -> list:
    """Lọc từ vựng theo danh sách cấp độ HSK (ví dụ: new-1, new-2, old-1)."""
    raw_data = json.loads(filepath.read_text(encoding="utf-8"))
    results = []
    seen = set()

    for entry in raw_data:
        simplified = entry.get("simplified", "").strip()
        if not simplified or simplified in seen:
            continue
        levels = set(entry.get("level", []))
        if target_levels and not (levels & target_levels):
            continue

        forms = entry.get("forms") or []
        first_form = forms[0] if forms else {}
        trans = first_form.get("transcriptions") or {}
        pinyin = trans.get("pinyin", "").strip()
        meanings_en = first_form.get("meanings") or []
        freq = entry.get("frequency", 999999)

        seen.add(simplified)
        results.append({
            "char": simplified,
            "pinyin": pinyin,
            "levels": sorted(levels),
            "frequency": freq,
            "meanings_en": meanings_en[:3],
        })

    results.sort(key=lambda x: (x["frequency"], len(x["char"]), x["char"]))
    return results


def build_vocab_pool(raw_files: dict, target_levels: set) -> list:
    hv_map = load_unihan_vietnamese(raw_files["unihan_readings"])
    mmah_map = load_makemeahanzi(raw_files["makemeahanzi"])
    hsk_entries = parse_hsk_entries(raw_files["hsk"], target_levels)

    pool = []
    for item in hsk_entries:
        ch = item["char"]
        pool.append({
            "char": ch,
            "pinyin": item["pinyin"],
            "hanviet": format_hanviet(ch, hv_map),
            "meaning_en": "; ".join(item["meanings_en"]),
            "meaning_vi": "",
            "levels": item["levels"],
            "frequency": item["frequency"],
            "structure_draft": format_structure_hint(ch, mmah_map),
        })
    return pool


def build_pack_scaffold(pack_id: str, title: str, words: list, raw_files: dict) -> dict:
    hv_map = load_unihan_vietnamese(raw_files["unihan_readings"])
    mmah_map = load_makemeahanzi(raw_files["makemeahanzi"])
    hsk_all = {e["char"]: e for e in parse_hsk_entries(raw_files["hsk"], set())}

    base_elements = words[:4]
    elements = {}
    for idx, w in enumerate(words):
        hsk_info = hsk_all.get(w, {})
        is_base = idx < 4
        entry = {
            "char": w,
            "pinyin": hsk_info.get("pinyin", "TODO_PINYIN"),
            "hanviet": format_hanviet(w, hv_map),
            "meaning": f"TODO ({'; '.join(hsk_info.get('meanings_en', [])[:2])})" if hsk_info else "TODO_MEANING",
            "icon": "fluent-emoji-flat:sparkles",
            "type": "base" if is_base else "forged",
            "tier": 0 if is_base else 1,
            "structure": format_structure_hint(w, mmah_map),
        }
        if not is_base:
            entry["recipe"] = [base_elements[0], base_elements[1]]
        elements[w] = entry

    return {
        "packId": pack_id,
        "title": title,
        "description": f"Gói chủ đề {title} (khung tạo tự động, cần điền nghĩa Việt, icon và công thức ghép).",
        "baseElements": base_elements,
        "elements": elements,
    }


def main():
    parser = argparse.ArgumentParser(description="Tạo kho từ vựng HSK + Hán-Việt + Chiết tự cho Hanzi Alchemy")
    parser.add_argument("--raw-dir", default="data/raw", help="Thư mục lưu cache dữ liệu gốc (mặc định: data/raw)")
    parser.add_argument("--hsk", default="new-1,new-2", help="Các cấp độ HSK cần lọc, cách nhau bởi dấu phẩy (vd: new-1,new-2 hoặc old-1,old-2)")
    parser.add_argument("--out", default="data/vocab_pool_hsk12.json", help="File JSON đầu ra cho kho từ vựng")
    parser.add_argument("--offline", action="store_true", help="Chỉ đọc file có sẵn trong --raw-dir, không tải từ mạng")
    parser.add_argument("--scaffold-pack", default="", help="Tạo file khung data/pack_<id>.json từ danh sách --words")
    parser.add_argument("--title", default="Gói Chủ Đề Mới", help="Tiêu đề gói khi dùng --scaffold-pack")
    parser.add_argument("--words", default="", help="Danh sách từ cách nhau bằng dấu phẩy (4 từ đầu làm baseElements)")
    args = parser.parse_args()

    root = Path(__file__).resolve().parent.parent
    raw_dir = root / args.raw_dir

    try:
        raw_files = ensure_raw_datasets(raw_dir, offline=args.offline)
    except Exception as exc:
        print(f"❌ Lỗi nạp dữ liệu gốc: {exc}")
        sys.exit(1)

    if args.scaffold_pack:
        words = [w.strip() for w in args.words.split(",") if w.strip()]
        if len(words) < 5:
            print("❌ --words cần tối thiểu 5 từ (4 nguyên tố gốc + ít nhất 1 từ ghép).")
            sys.exit(1)
        pack_data = build_pack_scaffold(args.scaffold_pack, args.title, words, raw_files)
        out_path = root / "data" / f"pack_{args.scaffold_pack}.json"
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(pack_data, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"✅ Đã sinh khung gói: {out_path} ({len(words)} từ)")
        print("👉 Bước tiếp theo: sửa trường meaning, icon, recipe rồi chạy `python scripts/validate_packs.py`.")
        return

    target_levels = {lv.strip() for lv in args.hsk.split(",") if lv.strip()}
    pool = build_vocab_pool(raw_files, target_levels)
    out_path = root / args.out
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(pool, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"✅ Đã xuất {len(pool)} từ vựng chuẩn (HSK {sorted(target_levels)}) vào: {out_path}")


if __name__ == "__main__":
    main()
