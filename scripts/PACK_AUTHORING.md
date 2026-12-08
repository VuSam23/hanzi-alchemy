# Quy trình 4 Bước Tạo Gói Từ Vựng Mới (Hanzi Alchemy)

> Mục tiêu: Đảm bảo 100% từ vựng ghép tới được, **không bịa bộ thủ**, **không sai thanh điệu Pinyin**, và **không gõ nhầm mã icon**.

## Chuẩn bị (Chạy 1 lần khi mới clone repo)
```bash
python scripts/fetch_refs.py
```
Lệnh này tải 2 file tham chiếu chuẩn vào `scripts/ref/` (đã nằm trong `.gitignore`):
- `scripts/ref/makemeahanzi.txt` (bộ thủ, IDS decomposition, etymology, pinyin chuẩn).
- `scripts/ref/valid_icons.json` (toàn bộ mã icon hợp lệ của 4 bộ phẳng: `fluent-emoji-flat`, `flat-color-icons`, `fluent-color`, `icon-park`).

---

## Bước 1: Thiết kế cây công thức & Duyệt logic
Tạo file nháp tối giản (ví dụ `draft_travel.json`) chỉ gồm `packId`, `title`, `description`, `baseElements` và danh sách `items` (`char`, `meaning`, `recipe`, `tier`), sau đó rà soát logic đời sống trước khi điền chi tiết.

## Bước 2: Dựng khung bằng `scaffold_pack.py`
```bash
python scripts/scaffold_pack.py --draft draft_travel.json
```
Script tự động bơm gợi ý `pinyin` và đính kèm `_etymology_ref` (dữ liệu gốc Khang Hy / Make Me a Hanzi) cho từng chữ vào `data/pack_<id>.json`.

## Bước 3: Biên tập học thuật & Chọn Icon
- Điền `hanviet` chuẩn (âm Hán-Việt viết hoa chữ cái đầu).
- Chọn `icon` trong `scripts/ref/valid_icons.json` (không trùng trong cùng gói, mảng màu sáng rõ trên nền tối `#16071B`) theo thứ tự ưu tiên 4 tầng:
  1. `fluent-emoji-flat` (ưu tiên số 1)
  2. `flat-color-icons` (màu phẳng không viền)
  3. `fluent-color` (hệ Microsoft Fluent)
  4. `icon-park` (bổ sung khái niệm đời sống / Á Đông khi 3 bộ trên thiếu)
- Viết `structure` bằng tiếng Việt tự nhiên **chỉ dựa trên `_etymology_ref`**, tuyệt đối không tự suy đoán bộ thủ.
- Xóa toàn bộ key tạm bắt đầu bằng `_` (như `_etymology_ref`) và đảm bảo không còn `TODO`.

## Bước 4: Kiểm định cứng, Sinh âm thanh & Nghiệm thu trực quan
```bash
python scripts/validate_packs.py
python scripts/generate_audio.py
python scripts/build_audit_report.py
```
1. `validate_packs.py` phải đạt **0 lỗi `[FAIL]`** (schema, 0 key `_`, 0 `TODO`, 0 trùng recipe, 0 trùng icon, icon tồn tại trong `valid_icons.json`, 100% BFS reachability) và kiểm tra mọi `[WARN]` (từ đa âm Pinyin / cặp trùng chéo giữa các gói).
2. `generate_audio.py` tự sinh bổ sung file `.mp3` giọng đọc AI (`zh-CN-XiaoxiaoNeural`) vào `assets/audio/` cho các từ mới.
3. Đăng ký gói mới vào `js/config/packs.js`.
4. Mở `tools/audit-report.html` (và `tools/audit-for-ai.md`) để nghiệm thu trực quan lần cuối.

