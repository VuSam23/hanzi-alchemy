# ROADMAP - Hanzi Alchemy (`hanzi-alchemy`)

## 1. Tổng quan & Mục tiêu
- **Mục tiêu:** Web game học tiếng Trung theo cơ chế Ghép Ý Niệm (*Concept Alchemy* / *Little Alchemy 2* style) chạy tĩnh trên GitHub Pages.
- **Đối tượng phục vụ:** Người mới học tiếng Trung (HSK 1–2) ghi nhớ từ vựng qua hình ảnh trực quan, âm Hán-Việt, cấu tạo chữ và phát âm bản ngữ.
- **Chức năng cốt lõi:**
  1. Bàn chơi kéo-thả tự do (`Cardless Floating Icons`), chạm 1 lần triệu hồi, chạm đúp nhân đôi, đẩy lệch `-48px` trên cảm ứng, lực đẩy chống chồng chéo và từ trường cộng hưởng.
  2. Hệ thống 3 Gói Chủ Đề (`pack_nature.json`, `pack_antonyms.json` dùng xúc tác `反`, `pack_kitchen.json`) kèm script kiểm định đồ thị `scripts/validate_packs.py`.
  3. Kho thẻ thông minh (`còn X` / `✓ Xong`, tự đẩy thẻ xong xuống đáy, nút gạt `Ẩn thẻ đã xong`).
  4. Cơ chế ghi nhớ sâu: Chế độ Luyện Chữ (`studyMode` ẩn nghĩa Việt & Pinyin trên bàn), sự kiện `Vết Nứt Ký Ức` (Memory Rift), Bách Khoa Chữ hiển thị nhánh tiến hóa.
  5. Lưu tiến độ đa gói trong `localStorage` (`schemaVersion: 4`) và Xuất/Nhập file sao lưu `.json`.

## 2. Tech Stack & Cấu trúc thư mục
- **Tech Stack:** HTML5, CSS3, Tailwind CSS (CDN), `iconify-icon` (`fluent-emoji-flat`), Vanilla JS ES6 Modules, Web Audio API & Web Speech API (`zh-CN`).
- **Thư mục dự án:**
  - `index.html`, `css/`, `js/`, `data/`, `scripts/validate_packs.py` (đã khởi tạo từ `prototype.html`).
  - `.agents/skills/`: Bộ Agent Skills điều phối qua `GEMINI.md`.

## 3. Quy tắc cốt lõi
- Tuân thủ skill `engineer`: tối đa `300` dòng/file, đường dẫn tương đối `./`, không để dữ liệu từ vựng cứng trong JS.
- Không dùng `alert()`/`confirm()`; luôn kiểm thử qua local HTTP server bằng `playwright-cli` trước khi chốt hoàn thành.

## 4. Tiến độ công việc
### Phase 0 & 1: Nguyên mẫu & Dữ liệu
- [x] Hoàn thiện bản nguyên mẫu 1 file (`prototype.html`) đầy đủ gameplay & sư phạm.
- [x] Tạo bộ 3 gói dữ liệu `data/pack_*.json` và `scripts/validate_packs.py`.

### Phase 2: Tái cấu trúc Modular MVC
- [x] Khởi tạo cấu trúc thư mục `index.html`, `css/`, `js/` theo kiến trúc ES6 Modules.
- [x] Kiểm định toàn bộ file `<= 300` dòng, chạy `python scripts/validate_packs.py` (pass 100%) và kiểm tra cú pháp JS / HTTP 200.
- [x] Kiểm thử trình duyệt thực tế qua Chrome CDP trên Desktop (`1280x800`) & Mobile (`375x812`): 0 lỗi console/404, ghép `水 + 土 = 泥`, `studyMode`, Bách Khoa + chuyển 3 Pack, Vết Nứt Ký Ức `375px` & Xuất/Nhập JSON pass 100%.

### Phase 3: Tối ưu & Phát hành GitHub Pages
- [x] Tích hợp `scripts/build_vocab_pool.py` & `.gitignore` (loại trừ `data/raw/`, `data/vocab_pool_*.json`, `prototype.html`).
- [x] Kiểm toán bảo mật (`security-and-hardening`: giới hạn file backup 1MB, chống prototype pollution, `escapeHtml` chống XSS) & hiệu năng (`performance-optimization`: cache `sbRect`, giảm `querySelectorAll` khi kéo, `will-change` GPU).
- [x] Rà soát phát hành GitHub Pages (`shipping-and-launch`): đường dẫn tương đối `./`, SVG favicon tránh 404, 0 lỗi Console/Network, toàn bộ file `<= 300` dòng.
- [x] Tinh gọn UI & kiểm định học thuật: gỡ bỏ `#questBar`, cô lập `isolate z-0` + `nextBoundedZ`, thêm kiểm tra trùng `icon` trong `scripts/validate_packs.py`; hoàn thiện `antonyms` (37 từ, bổ sung `晚`), `kitchen` (35 từ, `菜汤`→`炒面`), `nature` (34 từ, đồng bộ `米饭`/`粥`) và công cụ `scripts/build_audit_report.py`.
- [x] Xây dựng Pipeline sinh & kiểm định dữ liệu gói mới (`scripts/fetch_refs.py`, `scripts/ref_loader.py`, `scripts/scaffold_pack.py`, `scripts/PACK_AUTHORING.md`), nâng cấp `scripts/validate_packs.py` kiểm tra đa bộ 4 icon (`7.058` mã trong `valid_icons.json`), hỗ trợ `./assets/icons/*.svg`, Cross-pack `A+B`, Pinyin vs `makemeahanzi.txt` & chặn key `_` / `TODO`.
- [x] Nâng cấp giọng đọc AI (`scripts/generate_audio.py` xuất `99` file `.mp3` `zh-CN-XiaoxiaoNeural` vào `assets/audio/`, tổng `1085.9 KB`; `js/services/audio-service.js` phát `.mp3` tên Unicode hex + fallback Web Speech API).
- [x] Tinh chỉnh UI/UX & Accessibility (`ui-ux-pro-max`, `accessibility-engineering`): vùng chạm Mobile `44×44px` (`w-14` toolbar, `w-11 h-11` buttons), tương phản watermark, `aria-label`, `role="dialog"`, đóng modal bằng `Escape`, `prefers-reduced-motion`, kèm script E2E `scripts/e2e_audit.mjs`.
- [x] Nâng cấp `tools/audit-report.html` (`scripts/templates/audit_vision.js`, `audit_utils.js`, `audit_client.js`): xuất ảnh lưới Contact Sheet 6 cột PNG không dính tainted canvas, tích hợp Gemini Vision API (`gemini-3.5-flash-lite` + fallback `2.5-flash`) + Iconify Search lọc 4 bộ & nút Copy lệnh sửa cho Antigravity.
- [x] Tạo 8 icon hình học tương phản cục bộ (`assets/icons/*.svg`) thay thế các cặp đối nghĩa trừu tượng (`大/小`, `高/矮`, `长/短`, `重/轻`) trong `pack_antonyms.json` (trả `旧` về `hourglass-done`), hỗ trợ `renderIconHtml` (`draggable="false"`) & nhúng `window.__LOCAL_SVG_MAP__` cho `file://`.
- [x] Bổ sung cơ chế tự động bỏ tích "Cần sửa" trong `tools/audit-report.html` (`reconcileResolvedIcons` khi `flaggedIcon` đổi + giữ tương thích ngược nếu thiếu `flaggedIcon`; `applyVisionFindings` tự gỡ cờ `[AI]:` cũ không còn lỗi khi AI soi lại, giữ nguyên ghi chú/cờ thủ công).
- [x] Bổ sung Mini-mode **🎯 Ôn nhanh** (`js/views/review-quiz-modal.js`, tối đa 5 câu nghe `.mp3`/nghĩa Việt từ 4+ từ đã mở, tự phát âm sau 150ms & phản hồi 850ms kèm Pinyin/nghĩa) và Modal chúc mừng đạt `100%` gói (`js/views/pack-complete-modal.js`, hiện sau 1.5s kèm nút chuyển gói chưa hoàn thành kế tiếp).
- [x] Tinh chỉnh AI Vision (`scripts/templates/audit_vision.js` khóa `responseSchema` chỉ trả `{ char, reason, searchKeywords }`, bỏ `suggestReplaceWord` và `icon-park`), tăng sáng viền SVG so sánh (`#7E5A9B` → `#B794D4`) và thêm viền sáng nhẹ `.el-icon` trong `css/styles.css`.
- [x] Điều chỉnh cân bằng quầng sáng `goldAura` (`8px / 0.48` → `15px / 0.72`) và bổ sung hiệu ứng hút sáng `.tile-match-glow` (`syncMatchGlow` trong `js/views/workspace-physics.js` + `js/views/workspace-view.js`) khi kéo 2 thẻ vào vùng va chạm tạo từ mới (`scale(1.06)`, viền `#FACC15`, transition `120ms`).
- [x] Hoàn thiện gói từ vựng thứ 4 `data/pack_human.json` (**Con Người & Gia Đình**, 34 từ, 5 gốc `人/女/子/手/心`, 4 tầng ghép, kèm `"hsk": 1..4` và `woman-with-bunny-ears` cho `姐妹`), đăng ký trong `js/config/packs.js` (`🏡`), hiển thị badge `HSK X` ở `js/views/modal-view.js`, kiểm định `hsk` ở `scripts/validate_packs.py`, và sinh bổ sung `15` file `.mp3` (`129` từ duy nhất / `1590.5 KB`).
- [x] Hoàn thiện PWA (`manifest.json`, `version.json` `1.0.0`, bộ icon & Open Graph `assets/branding/*` sinh qua `scripts/gen_branding.mjs`), thẻ Open Graph/iOS Web App ở `index.html`, chống bounce `overscroll-behavior: none` (`css/styles.css`) và mở khóa đồng bộ `AudioContext` + `speechAudio` ở cú chạm đầu (`js/services/audio-service.js`).
- [x] Phát hành nâng cấp `v1.0.1`: Gợi ý 2 nấc `A + ?` → `A + B` (`js/controllers/toolbar-controller.js`), lưu & ưu tiên ôn từ hay sai `missedChars` trong Ôn nhanh (`js/models/state-model.js`, `js/views/review-quiz-modal.js`), và kiểm tra/thông báo phiên bản mới (`js/services/update-service.js`, `js/app.js`, `version.json`, `index.html`).
- [x] Hoàn tất **Sprint 1 (`v1.1.0`) — Nền móng Dữ liệu v5 & Kiến trúc sạch**: làm giàu `radicals` + `phonetic` chọn lọc qua `scripts/enrich_packs.py` (`31` mục có gợi âm chuẩn HSK 1–2), cập nhật `scripts/validate_packs.py` giữ cross-pack `[WARN]`, nâng `schemaVersion: 5` tách `discovered` + `vocab` (`state-migrate.js`, `srs-engine.js`), bỏ tăng `mastery` khi kéo thả, thêm nút `✓ Đã thuộc` trong Bách khoa (`modal-view.js`), và kéo gọn `game-controller.js` (`270`), `workspace-view.js` (`241`), `css/styles.css` (`242`) về `<= 285` dòng.
- [x] Hoàn tất **Sprint 2 (`v1.2.0`) — Đại tu Mobile 375px & Thao tác chạm**: tách `css/mobile.css` (`44` dòng) biến sidebar thành Drawer trượt phải dưới `640px` kèm chip `#btnMobileDrawer` (`📚 X/Y`), tự khép Drawer khi kéo thẻ sang bàn, mở zoom `viewport`, nghĩa Việt `line-clamp: 2`, thẻ bàn `Icon → Chữ Hán → Nghĩa Việt` + badge Pinyin góc trên-phải (`tile-renderer.js`), giảm `TOUCH_OFFSET_Y` (`-34`), chạm ngắn phát âm ngay & hoàn tác dọn bàn 5 giây (`modal-view.js`, `workspace-view.js`).
- [x] Hoàn tất **Sprint 3 (`v1.3.0`) — Động cơ SRS thực chiến & Vòng lặp quay lại tối giản**: tách `js/services/quiz-builder.js` (`143` dòng) sinh bộ 5 câu theo trọng số `vocab` (`sai ×5 > đến hạn ×4 > mới ×3 > duy trì ×1`, bỏ `known`, bỏ 5 gốc khi mở `>= 10` từ) trộn 4 dạng câu (`audio_meaning`, `meaning_hanzi`, `hanzi_hanviet`, `tone_pinyin` xử lý cả `ü`); nâng cấp `js/views/review-quiz-modal.js` (`247` dòng) thêm nút **❓ Chưa biết**, delay `700ms`/`1800ms` kèm **Tiếp tục →** + phím `Enter`/`Space`; thay `#xpText` bằng **Mục tiêu hôm nay (`Hôm nay: X/10`) + Streak (`🔥 N`)** theo ngày lịch local (`srs-engine.js`, `state-migrate.js`, `state-model.js`, `pack-complete-modal.js`), badge đến hạn `#quizDueBadge`, nút `✓ Đã biết`, và `#firstRunHint` ẩn sau lần ghép đầu tiên.
- [x] Hoàn tất **Sprint 4 (`v1.4.0`) — Chiều sâu Hán ngữ & Bảo vệ dữ liệu người dùng**: bổ sung `"hsk"` cho 3 gói cũ (`nature`, `antonyms`, `kitchen`) và tính **Độ phủ HSK thật** qua `preloadAllPacks`/`computeHskCoverage` (`js/services/pack-service.js`); cải tổ thẻ Bách khoa (`js/views/modal-view.js`: `structure` → `phonetic` → `Mẹo ghép nhớ nghĩa`, bỏ badge loại thừa, giữ `HSK X` + `Cần ôn`/`Đã thuộc`); thêm tab `Bộ thủ` & 10 biến thể (`js/views/radical-view.js`); tách `#settingsModal` kèm cảnh báo In-app Browser VN (`Zalo/FB`), **Focus Trap** (`js/views/settings-modal.js`) và nhắc sao lưu mỗi mốc `15` từ mới.
- [x] Hoàn tất **Sprint 5 (`v1.5.0`) — Câu ví dụ thực chiến, Chữ đa âm, Build Tailwind tĩnh & Service Worker Offline**: bổ sung `example` (4–7 chữ tự nhiên) cho toàn bộ `140` mục ở 4 gói & `pinyinAlt` cho `11` chữ đa âm (`长, 重, 好, 少, 假, 大, 便宜, 子, 高兴, 从, 喝`), siết kiểm định `scripts/validate_packs.py`; hiển thị câu ví dụ + âm phụ trong Bách khoa (`modal-view.js`) và thêm câu hỏi **Điền vào chỗ trống (`cloze_hanzi`)** vào `quiz-builder.js` & `review-quiz-modal.js`; biên dịch tĩnh `css/tailwind.min.css` qua `scripts/build_tailwind.mjs` thay thế CDN runtime; triển khai `sw.js` + kích hoạt `registration.update()` ở `js/services/update-service.js` & `js/app.js`.
- [x] Phát hành **v1.5.1 — Kênh Gửi góp ý người dùng (Google Apps Script)**: tạo `js/services/feedback-service.js` (`POST no-cors`, kiểm tra mạng, giới hạn `3–500` ký tự, khóa chống gửi trùng `30s` bọc `try/catch`), nhúng form **💬 Góp ý & Báo lỗi** (`font-size: 16px`, đếm `0/500`, giữ nháp khi lỗi/cooldown) trong `#settingsModal` (`js/views/settings-modal.js`), thêm nút `💬 Góp ý cải tiến` trong `pack-complete-modal.js`, cập nhật `trapFocusInModal` cho `textarea`, rebuild `css/tailwind.min.css` & nâng `sw.js` (`hanzi-alchemy-v1.5.1`).

## 5. Trạng thái hiện tại & Bước tiếp theo
- **Đang dừng ở:** **Hoàn tất trọn bộ Sprint 1–5 + Kênh Góp ý (`v1.5.1`)** — Pass kiểm định Desktop (`1280×800`) & Mobile (`375×812`).
- **Việc tiếp theo:** Sẵn sàng phát hành / đẩy lên GitHub Pages khi người dùng yêu cầu.
