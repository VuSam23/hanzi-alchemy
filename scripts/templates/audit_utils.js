(function (global) {
    const STORAGE_KEY = 'hanzi_audit_reviews_v1';
    const GEMINI_KEY_STORAGE = 'hanzi_audit_gemini_key';
    const SCHEMA_VERSION = 1;

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function stripAccents(str) {
        return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    }

    function reviewKey(packId, char) {
        return `${packId}::${char}`;
    }

    function loadReviews() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return {};
            const parsed = JSON.parse(raw);
            if (parsed && parsed.schemaVersion === SCHEMA_VERSION && parsed.reviews && typeof parsed.reviews === 'object') {
                return parsed.reviews;
            }
        } catch (e) {
            console.warn('Could not load audit reviews:', e);
        }
        return {};
    }

    function saveReviews(reviews) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, reviews }));
        } catch (e) {
            console.warn('Could not save audit reviews:', e);
        }
    }

    function loadGeminiKey() {
        try { return localStorage.getItem(GEMINI_KEY_STORAGE) || ''; } catch { return ''; }
    }

    function saveGeminiKey(key) {
        try {
            if (key) localStorage.setItem(GEMINI_KEY_STORAGE, key);
            else localStorage.removeItem(GEMINI_KEY_STORAGE);
        } catch (e) {
            console.warn('Could not save Gemini key:', e);
        }
    }

    function fallbackCopy(text, count, onToast) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
            document.execCommand('copy');
            onToast(`📋 Đã copy lệnh sửa (${count} mục) cho Antigravity!`);
        } catch {
            onToast('❌ Trình duyệt chặn copy tự động.', true);
        }
        ta.remove();
    }

    function copyMarkdown(flagged, onToast) {
        if (flagged.length === 0) {
            onToast('Chưa có từ nào được tick "Cần sửa".', true);
            return;
        }
        const grouped = new Map();
        flagged.forEach(({ pack, item, note, selectedIcon }) => {
            if (!grouped.has(pack.packId)) grouped.set(pack.packId, { title: pack.title, rows: [] });
            const iconPart = selectedIcon ? ` | Đổi icon -> \`${selectedIcon}\`` : '';
            const notePart = note || 'Cần kiểm tra lại';
            grouped.get(pack.packId).rows.push(`- **${item.char}** (${item.pinyin} — ${item.meaning}): ${notePart}${iconPart}`);
        });

        const lines = [
            'Áp dụng skill `engineer` (Plan-First, giữ mỗi file <= 300 dòng). Hãy sửa các mục dưới đây trong `data/pack_*.json`, sau đó chạy `python scripts/validate_packs.py --strict-refs` và `python scripts/build_audit_report.py`:',
            '',
            `### Danh sách cần sửa (${flagged.length} mục)`
        ];
        grouped.forEach((group, pid) => {
            lines.push(`\n**Gói ${group.title} (\`data/pack_${pid}.json\`):**`);
            lines.push(...group.rows);
        });
        const text = lines.join('\n');

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text)
                .then(() => onToast(`📋 Đã copy lệnh sửa (${flagged.length} mục) cho Antigravity!`))
                .catch(() => fallbackCopy(text, flagged.length, onToast));
        } else {
            fallbackCopy(text, flagged.length, onToast);
        }
    }

    function renderCandidatesHtml(rev) {
        const candidates = Array.isArray(rev.suggestions) ? rev.suggestions : [];
        if (candidates.length === 0) return '';
        const pills = candidates.map(iconId => {
            const cls = rev.selectedIcon === iconId
                ? 'bg-amber-400/25 border-amber-300 ring-1 ring-amber-300'
                : 'bg-white/5 hover:bg-white/15 border-white/15';
            return `<button type="button" data-pick-icon="${escapeHtml(iconId)}" title="${escapeHtml(iconId)}" class="p-1 rounded-lg border transition ${cls}"><iconify-icon icon="${escapeHtml(iconId)}" width="24" height="24"></iconify-icon></button>`;
        }).join('');
        const picked = rev.selectedIcon ? `<div class="text-[10px] text-amber-300 mt-1 truncate">Đã chọn: <code>${escapeHtml(rev.selectedIcon)}</code></div>` : '';
        return `<div class="mt-2 pt-2 border-t border-white/10"><div class="text-[10px] font-bold text-emerald-300/90 mb-1">Gợi ý icon (bấm chọn):</div><div class="flex flex-wrap gap-1.5">${pills}</div>${picked}</div>`;
    }

    function hashStr(str) {
        let h = 2166136261;
        for (let i = 0; i < str.length; i++) {
            h ^= str.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return (h >>> 0).toString(36);
    }

    function getIconSignature(item) {
        if (!item || !item.icon) return '';
        const svgMap = global.__LOCAL_SVG_MAP__ || {};
        const svg = svgMap[item.icon];
        return svg ? `${item.icon}::${hashStr(svg)}` : item.icon;
    }

    function stripAiNote(note) {
        if (!note) return '';
        return String(note)
            .split(' | ')
            .map(part => part.trim())
            .filter(part => part && !part.startsWith('[AI]:'))
            .join(' | ');
    }

    function reconcileResolvedIcons(packs, reviews) {
        const itemByKey = {};
        (packs || []).forEach(p => {
            (p.items || []).forEach(it => {
                itemByKey[reviewKey(p.packId, it.char)] = it;
            });
        });

        let resolved = 0;
        for (const k of Object.keys(reviews || {})) {
            const rev = reviews[k];
            if (!rev || !rev.flagged) continue;
            if (!rev.flaggedIcon) continue;
            const item = itemByKey[k];
            if (!item) continue;
            if (rev.flaggedIcon === getIconSignature(item)) continue;

            const manualNote = stripAiNote(rev.note);
            if (manualNote) {
                reviews[k] = { flagged: false, note: manualNote };
            } else {
                delete reviews[k];
            }
            resolved++;
        }
        return resolved;
    }

    global.__AUDIT_UTILS__ = {
        escapeHtml,
        stripAccents,
        reviewKey,
        loadReviews,
        saveReviews,
        loadGeminiKey,
        saveGeminiKey,
        copyMarkdown,
        renderCandidatesHtml,
        getIconSignature,
        stripAiNote,
        reconcileResolvedIcons
    };
})(window);
