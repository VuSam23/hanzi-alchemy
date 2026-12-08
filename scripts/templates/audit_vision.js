(function (global) {
    const ICON_PREFIXES = 'fluent-emoji-flat,flat-color-icons,fluent-color';
    const ICON_SEARCH_CACHE = new Map();
    const wait = (ms) => new Promise(r => setTimeout(r, ms));

    function drawEllipsisText(ctx, text, x, y, maxWidth) {
        const str = String(text || '');
        if (ctx.measureText(str).width <= maxWidth) {
            ctx.fillText(str, x, y);
            return;
        }
        let trimmed = str;
        while (trimmed.length > 1 && ctx.measureText(trimmed + '…').width > maxWidth) {
            trimmed = trimmed.slice(0, -1);
        }
        ctx.fillText(trimmed + '…', x, y);
    }

    async function getSvgDataUrl(item) {
        let svgText = (global.__LOCAL_SVG_MAP__ && global.__LOCAL_SVG_MAP__[item.icon]) || '';
        if (!svgText) {
            const selector = `#auditTableBody tr[data-char="${CSS.escape(item.char)}"] iconify-icon`;
            const el = document.querySelector(selector);
            const shadowSvg = el?.shadowRoot?.querySelector('svg');
            if (shadowSvg) {
                svgText = shadowSvg.outerHTML;
            } else if (item.icon && item.icon.includes(':')) {
                const [prefix, name] = item.icon.split(':', 2);
                try {
                    const resp = await fetch(`https://api.iconify.design/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`);
                    if (resp.ok) svgText = await resp.text();
                } catch {}
            }
        }

        if (!svgText) return null;
        if (!svgText.includes('xmlns=')) {
            svgText = svgText.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
        }
        svgText = svgText.replace(/<svg\b([^>]*)>/, (m, attrs) => {
            const cleaned = attrs.replace(/\s(?:width|height)="[^"]*"/g, '');
            return `<svg${cleaned} width="84" height="84">`;
        });
        return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
    }

    function loadImg(src) {
        return new Promise((resolve) => {
            if (!src) return resolve(null);
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => resolve(null);
            img.src = src;
        });
    }

    async function buildContactSheetCanvas(pack, onProgress) {
        const cols = 6;
        const cellW = 220;
        const cellH = 205;
        const pad = 16;
        const headerH = 56;
        const rows = Math.ceil(pack.items.length / cols);
        const canvas = document.createElement('canvas');
        canvas.width = cols * cellW + pad * 2;
        canvas.height = headerH + rows * cellH + pad * 2;

        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#16071B';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = '#FDE68A';
        ctx.font = 'bold 22px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`Hanzi Alchemy — ${pack.title} (${pack.packId}, ${pack.items.length} từ)`, pad, 38);

        for (let i = 0; i < pack.items.length; i++) {
            const item = pack.items[i];
            if (onProgress && i % 6 === 0) onProgress(`Đang vẽ ảnh lưới (${i + 1}/${pack.items.length})...`);

            const col = i % cols;
            const row = Math.floor(i / cols);
            const x = pad + col * cellW;
            const y = headerH + pad + row * cellH;

            ctx.fillStyle = '#220D2A';
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.25)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(x + 6, y + 6, cellW - 12, cellH - 12, 14);
            ctx.fill();
            ctx.stroke();

            const dataUrl = await getSvgDataUrl(item);
            const img = await loadImg(dataUrl);
            if (img) {
                ctx.drawImage(img, x + (cellW - 84) / 2, y + 18, 84, 84);
            } else {
                ctx.fillStyle = '#F43F5E';
                ctx.font = 'bold 14px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText('NO ICON', x + cellW / 2, y + 64);
            }

            ctx.textAlign = 'left';
            ctx.fillStyle = '#A78BFA';
            ctx.font = 'bold 11px sans-serif';
            ctx.fillText(`#${item.index}`, x + 16, y + 26);

            ctx.textAlign = 'center';
            ctx.fillStyle = '#FDE68A';
            ctx.font = 'bold 22px "Noto Serif SC", serif';
            drawEllipsisText(ctx, item.char, x + cellW / 2, y + 130, cellW - 24);

            ctx.fillStyle = '#F8FAFC';
            ctx.font = 'bold 13px "Plus Jakarta Sans", sans-serif';
            drawEllipsisText(ctx, item.meaning, x + cellW / 2, y + 154, cellW - 24);

            ctx.fillStyle = '#C4B5FD';
            ctx.font = '11px monospace';
            const shortIcon = String(item.icon || '').split('/').pop().split(':').pop();
            drawEllipsisText(ctx, shortIcon, x + cellW / 2, y + 178, cellW - 24);
        }
        return canvas;
    }

    async function downloadContactSheetPng(pack, onProgress) {
        const canvas = await buildContactSheetCanvas(pack, onProgress);
        const url = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = url;
        a.download = `contact-sheet-${pack.packId}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
    }

    async function searchIconifyCandidates(keywords) {
        const collected = [];
        const seen = new Set();
        for (const rawKw of (keywords || []).slice(0, 3)) {
            const kw = String(rawKw || '').trim().toLowerCase();
            if (!kw) continue;
            let hits = ICON_SEARCH_CACHE.get(kw);
            if (!hits) {
                await wait(240);
                try {
                    const url = `https://api.iconify.design/search?query=${encodeURIComponent(kw)}&prefixes=${ICON_PREFIXES}&limit=8`;
                    const resp = await fetch(url);
                    hits = resp.ok ? ((await resp.json()).icons || []) : [];
                } catch {
                    hits = [];
                }
                ICON_SEARCH_CACHE.set(kw, hits);
            }
            for (const iconName of hits) {
                if (!seen.has(iconName)) {
                    seen.add(iconName);
                    collected.push(iconName);
                }
                if (collected.length >= 6) return collected;
            }
        }
        return collected;
    }

    function translateGeminiHttpError(status, detail) {
        if (status === 400) return `Yêu cầu hoặc Gemini API Key không hợp lệ (400). ${detail}`;
        if (status === 401 || status === 403) return 'Gemini API Key sai, hết hạn hoặc chưa bật quyền Generative Language API (403).';
        if (status === 429) return 'Vượt hạn mức gọi Gemini API (429). Vui lòng đợi ít phút rồi thử lại.';
        return `Lỗi từ Gemini API (HTTP ${status}): ${detail || 'Không xác định'}`;
    }

    async function runGeminiVisionAudit(pack, apiKey, onProgress) {
        const canvas = await buildContactSheetCanvas(pack, onProgress);
        const base64Png = canvas.toDataURL('image/png').split(',')[1];

        onProgress('Đang gửi ảnh lưới tới Gemini Vision để soi lỗi...');
        const prompt = [
            `Bạn đang kiểm định ảnh lưới Contact Sheet của gói từ vựng "${pack.title}" (${pack.packId}) trên nền tím tối #16071B.`,
            'Danh sách chữ Hán (char) và nghĩa tiếng Việt đã được chuẩn hóa học thuật — TUYỆT ĐỐI KHÔNG đề xuất đổi từ Hán hay sửa nghĩa tiếng Việt.',
            'Chỉ đánh giá duy nhất HÌNH VẼ ICON tại từng ô dựa trên 2 tiêu chí: (1) trực quan, khớp nghĩa tiếng Việt và không gây hiểu nhầm sang từ khác; (2) đủ độ sáng và độ tương phản trên nền tím tối #16071B.',
            'Trả về JSON array các object gồm đúng 3 trường: char (chữ Hán trong ảnh), reason (lý do ngắn gọn bằng tiếng Việt về hình vẽ icon), searchKeywords (2-3 từ khóa tiếng Anh đơn giản tìm icon thay thế).',
            'Nếu tất cả icon đều ổn, trả về mảng rỗng [].'
        ].join(' ');

        const models = ['gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-3-flash-preview'];
        const responseSchema = {
            type: 'ARRAY',
            items: {
                type: 'OBJECT',
                properties: {
                    char: { type: 'STRING' },
                    reason: { type: 'STRING' },
                    searchKeywords: { type: 'ARRAY', items: { type: 'STRING' } }
                },
                required: ['char', 'reason', 'searchKeywords']
            }
        };
        const reqBody = JSON.stringify({
            contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: 'image/png', data: base64Png } }] }],
            generationConfig: { responseMimeType: 'application/json', responseSchema, temperature: 0.2 }
        });

        let resp;
        let payload = {};
        for (const model of models) {
            onProgress(`Đang gọi ${model}...`);
            const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
            try {
                resp = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: reqBody });
            } catch {
                throw new Error('Không thể kết nối mạng tới Gemini API. Hãy kiểm tra kết nối Internet hoặc tường lửa.');
            }
            payload = await resp.json().catch(() => ({}));
            if (resp.status !== 404) break;
        }
        if (!resp.ok) {
            throw new Error(translateGeminiHttpError(resp.status, payload?.error?.message || ''));
        }

        const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
        const cleaned = rawText.replace(/^```json\s*|\s*```$/g, '').trim();
        let findings;
        try {
            findings = JSON.parse(cleaned);
        } catch {
            throw new Error('Gemini trả về dữ liệu JSON không hợp lệ, vui lòng thử soi lại.');
        }
        if (!Array.isArray(findings)) {
            throw new Error('Phản hồi từ Gemini không phải danh sách mảng JSON.');
        }

        const validChars = new Set(pack.items.map(it => it.char));
        const filtered = findings.filter(f => f && validChars.has(f.char));

        onProgress(`Tìm thấy ${filtered.length} mục cần lưu ý. Đang tra Iconify...`);
        for (let i = 0; i < filtered.length; i++) {
            onProgress(`Đang tìm icon gợi ý (${i + 1}/${filtered.length})...`);
            filtered[i].candidates = await searchIconifyCandidates(filtered[i].searchKeywords);
        }
        return filtered;
    }

    function applyVisionFindings(pack, findings, reviews, utils) {
        const { reviewKey, getIconSignature, stripAiNote } = utils;
        const itemByChar = new Map((pack.items || []).map(it => [it.char, it]));
        const findingByChar = new Map((findings || []).map(f => [f.char, f]));
        let cleared = 0;

        for (const item of (pack.items || [])) {
            if (findingByChar.has(item.char)) continue;
            const k = reviewKey(pack.packId, item.char);
            const rev = reviews[k];
            if (!rev || !String(rev.note || '').includes('[AI]:')) continue;

            const manualNote = stripAiNote(rev.note);
            if (manualNote) {
                reviews[k] = { flagged: false, note: manualNote };
            } else {
                delete reviews[k];
            }
            if (rev.flagged) cleared++;
        }

        for (const f of (findings || [])) {
            const item = itemByChar.get(f.char);
            if (!item) continue;
            const k = reviewKey(pack.packId, f.char);
            const prev = reviews[k] || { flagged: false, note: '' };
            const manualNote = stripAiNote(prev.note);
            const aiText = `[AI]: ${f.reason}`;
            const mergedNote = manualNote ? `${manualNote} | ${aiText}` : aiText;
            reviews[k] = {
                ...prev,
                flagged: true,
                flaggedIcon: getIconSignature(item),
                note: mergedNote,
                suggestions: f.candidates || []
            };
        }
        return { applied: (findings || []).length, cleared };
    }

    global.__AUDIT_VISION__ = { downloadContactSheetPng, runGeminiVisionAudit, applyVisionFindings };
})(window);

