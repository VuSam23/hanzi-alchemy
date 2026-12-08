(function () {
    const DATA = window.__AUDIT_DATA__ || { packs: [], summary: {} };
    const {
        escapeHtml, stripAccents, reviewKey, loadReviews, saveReviews,
        loadGeminiKey, saveGeminiKey, copyMarkdown, renderCandidatesHtml,
        getIconSignature, reconcileResolvedIcons
    } = window.__AUDIT_UTILS__;
    const { downloadContactSheetPng, runGeminiVisionAudit, applyVisionFindings } = window.__AUDIT_VISION__;

    const state = {
        activePackId: DATA.packs[0]?.packId || '',
        filter: 'all',
        query: '',
        reviews: loadReviews(),
        confirmClearArmed: false
    };
    const autoResolvedCount = reconcileResolvedIcons(DATA.packs, state.reviews);
    if (autoResolvedCount > 0) saveReviews(state.reviews);

    let toastTimer = null;
    function showToast(msg, isError = false) {
        const el = document.getElementById('auditToast');
        if (toastTimer) clearTimeout(toastTimer);
        el.textContent = msg;
        el.className = `fixed bottom-4 right-4 z-50 px-4 py-2.5 rounded-xl border text-xs font-bold shadow-2xl ${
            isError ? 'bg-rose-950/95 border-rose-400/60 text-rose-100' : 'bg-[#130518]/95 border-amber-400/50 text-amber-100'
        }`;
        toastTimer = setTimeout(() => el.classList.add('hidden'), 3800);
    }

    function getActivePack() { return DATA.packs.find(p => p.packId === state.activePackId); }

    function getFlaggedEntries() {
        const flagged = [];
        DATA.packs.forEach(pack => pack.items.forEach(item => {
            const rev = state.reviews[reviewKey(pack.packId, item.char)];
            if (rev && rev.flagged) flagged.push({ pack, item, note: (rev.note || '').trim(), selectedIcon: rev.selectedIcon || '' });
        }));
        return flagged;
    }

    function renderHeader() {
        const s = DATA.summary;
        document.getElementById('reportMeta').textContent =
            `Sinh lúc ${DATA.generatedAt} • ${s.packCount} gói • Tổng ${s.totalWords} từ • ${s.totalWarnings} cảnh báo hệ thống`;
        document.getElementById('flaggedTotalBadge').textContent = String(getFlaggedEntries().length);

        const tabsEl = document.getElementById('packTabs');
        tabsEl.innerHTML = DATA.packs.map(p => {
            const active = p.packId === state.activePackId;
            const warnBadge = p.stats.warnings > 0
                ? `<span class="px-1.5 py-0.5 rounded-md bg-rose-500/25 text-rose-200 text-[10px]">${p.stats.warnings} ⚠️</span>`
                : `<span class="px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px]">0 ⚠️</span>`;
            const cls = active
                ? 'bg-amber-400 text-[#1E0B24] border-amber-300 shadow-md'
                : 'bg-white/5 hover:bg-white/10 text-purple-100 border-white/15';
            return `<button type="button" data-pack-tab="${escapeHtml(p.packId)}" class="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-extrabold transition ${cls}"><span>${escapeHtml(p.title)}</span><span class="opacity-75 text-[11px]">(${p.stats.total})</span>${warnBadge}</button>`;
        }).join('');
        tabsEl.querySelectorAll('[data-pack-tab]').forEach(btn => {
            btn.addEventListener('click', () => { state.activePackId = btn.dataset.packTab; renderAll(); });
        });

        const activePack = getActivePack();
        if (!activePack) return;
        const st = activePack.stats;
        const packFlagged = activePack.items.filter(it => state.reviews[reviewKey(activePack.packId, it.char)]?.flagged).length;
        document.getElementById('packStats').innerHTML = `
            <span class="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 font-bold text-amber-100">Tổng: ${st.total}</span>
            <span class="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 font-bold text-emerald-200">Gốc: ${st.base}</span>
            <span class="px-2.5 py-1 rounded-lg bg-purple-500/15 border border-purple-400/30 font-bold text-purple-200">Ghép: ${st.forged}</span>
            <span class="px-2.5 py-1 rounded-lg ${st.warnings > 0 ? 'bg-rose-500/20 border-rose-400/40 text-rose-200' : 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'} border font-bold">Cảnh báo: ${st.warnings}</span>
            <span class="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 font-bold text-amber-200">Đánh dấu: ${packFlagged}</span>
        `;

        const filters = [
            { id: 'all', label: 'Tất cả' },
            { id: 'base', label: 'Nguyên tố gốc' },
            { id: 'warnings', label: 'Có cảnh báo' },
            { id: 'flagged', label: 'Đã đánh dấu cần sửa' }
        ];
        const filterEl = document.getElementById('filterPills');
        filterEl.innerHTML = filters.map(f => {
            const cls = f.id === state.filter
                ? 'bg-amber-400/25 border-amber-300 text-amber-100'
                : 'bg-white/5 hover:bg-white/10 border-white/15 text-purple-200/80';
            return `<button type="button" data-filter="${f.id}" class="px-2.5 py-1 rounded-xl border text-xs font-bold transition ${cls}">${f.label}</button>`;
        }).join('');
        filterEl.querySelectorAll('[data-filter]').forEach(btn => {
            btn.addEventListener('click', () => { state.filter = btn.dataset.filter; renderAll(); });
        });
    }

    function renderTable() {
        const pack = getActivePack();
        const tbody = document.getElementById('auditTableBody');
        const emptyEl = document.getElementById('emptyState');
        if (!pack) return;

        const q = state.query.trim();
        const normQ = stripAccents(q);
        document.getElementById('btnClearSearch').classList.toggle('hidden', !q);

        const rows = pack.items.filter(item => {
            const rev = state.reviews[reviewKey(pack.packId, item.char)];
            if (state.filter === 'base' && item.type !== 'base') return false;
            if (state.filter === 'warnings' && item.warnings.length === 0) return false;
            if (state.filter === 'flagged' && !rev?.flagged) return false;
            if (!normQ) return true;
            return item.char.includes(q) || stripAccents(item.meaning).includes(normQ)
                || stripAccents(item.pinyin).includes(normQ) || stripAccents(item.hanviet).includes(normQ)
                || item.icon.toLowerCase().includes(normQ);
        });

        emptyEl.classList.toggle('hidden', rows.length > 0);
        tbody.innerHTML = rows.map(item => {
            const rev = state.reviews[reviewKey(pack.packId, item.char)] || { flagged: false, note: '' };
            const hasWarn = item.warnings.length > 0;
            const rowCls = hasWarn ? 'row-warning' : (rev.flagged ? 'row-flagged' : 'hover:bg-white/[0.03]');
            const iconStr = String(item.icon || '');
            const isLocal = iconStr.startsWith('./assets/icons/');
            const [iconPrefix, iconSlug] = isLocal
                ? ['local svg', iconStr.split('/').pop()]
                : (iconStr.includes(':') ? iconStr.split(':', 2) : ['', iconStr]);
            const prefixBadge = iconPrefix && iconPrefix !== 'fluent-emoji-flat'
                ? `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-500/25 border border-purple-400/40 text-purple-200">${escapeHtml(iconPrefix)}</span>`
                : '';
            const localSvg = isLocal && window.__LOCAL_SVG_MAP__ ? window.__LOCAL_SVG_MAP__[iconStr] : '';
            const iconTag = isLocal
                ? `<img src="${localSvg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(localSvg)}` : escapeHtml(`../${iconStr.slice(2)}`)}" width="40" height="40" alt="" class="el-icon">`
                : `<iconify-icon icon="${escapeHtml(iconStr)}" width="40" height="40" class="el-icon"></iconify-icon>`;

            const recipeHtml = item.type === 'base'
                ? '<span class="inline-block px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 font-bold">Nguyên tố gốc</span>'
                : `<div class="flex flex-wrap items-center gap-1 font-medium text-amber-100"><span class="px-1.5 py-0.5 rounded bg-white/10"><span class="font-hanzi">${escapeHtml(item.recipe[0]?.char)}</span> (${escapeHtml(item.recipe[0]?.meaning)})</span><span>+</span><span class="px-1.5 py-0.5 rounded bg-white/10"><span class="font-hanzi">${escapeHtml(item.recipe[1]?.char)}</span> (${escapeHtml(item.recipe[1]?.meaning)})</span></div>`;
            const evoHtml = item.evolutions.length === 0
                ? '<span class="text-purple-300/45 italic">Từ đích (không nhánh tiếp)</span>'
                : `<div class="flex flex-wrap gap-1">${item.evolutions.map(ev => `<span class="px-1.5 py-0.5 rounded-md bg-purple-950/70 border border-purple-400/25 text-purple-100 text-[11px]"><span class="font-hanzi text-amber-200">${escapeHtml(ev.char)}</span> (${escapeHtml(ev.meaning)})</span>`).join('')}</div>`;
            const warnHtml = hasWarn
                ? `<div class="mt-1.5 space-y-1">${item.warnings.map(w => `<div class="text-[11px] font-bold text-rose-300 bg-rose-500/15 border border-rose-400/35 px-2 py-0.5 rounded-md">⚠️ ${escapeHtml(w)}</div>`).join('')}</div>`
                : '';

            return `
                <tr class="${rowCls} align-top transition-colors" data-char="${escapeHtml(item.char)}">
                    <td class="py-3 px-3"><div class="flex flex-col items-start gap-1.5">${iconTag}${prefixBadge}<code class="text-[10px] text-purple-200/80 bg-black/30 px-1.5 py-0.5 rounded break-all">${escapeHtml(iconSlug)}</code></div></td>
                    <td class="py-3 px-3"><div class="flex items-baseline gap-2 flex-wrap"><span class="font-hanzi text-2xl font-black text-amber-200 leading-none">${escapeHtml(item.char)}</span><span class="font-bold text-emerald-300">${escapeHtml(item.pinyin)}</span></div><div class="font-extrabold text-amber-50 mt-1">${escapeHtml(item.meaning)} <span class="font-semibold text-amber-300/80">(${escapeHtml(item.hanviet)})</span></div><div class="text-[10px] text-purple-300/60 mt-0.5">#${item.index} • Tầng ${item.tier}</div>${warnHtml}</td>
                    <td class="py-3 px-3">${recipeHtml}</td>
                    <td class="py-3 px-3">${evoHtml}</td>
                    <td class="py-3 px-3 leading-relaxed text-purple-100/90">${escapeHtml(item.structure)}</td>
                    <td class="py-3 px-3">
                        <label class="inline-flex items-center gap-2 cursor-pointer select-none font-bold text-amber-200"><input type="checkbox" class="review-check w-4 h-4 accent-amber-400 rounded" ${rev.flagged ? 'checked' : ''}><span>Cần sửa</span></label>
                        <input type="text" class="review-note mt-2 w-full px-2.5 py-1.5 rounded-lg bg-[#120516] border border-purple-400/25 text-xs text-amber-50 placeholder-purple-300/40 focus:outline-none focus:border-amber-400/70" value="${escapeHtml(rev.note)}" placeholder="Ghi chú lỗi cần sửa...">
                        ${renderCandidatesHtml(rev)}
                    </td>
                </tr>
            `;
        }).join('');

        const itemByChar = new Map(pack.items.map(it => [it.char, it]));
        tbody.querySelectorAll('tr[data-char]').forEach(tr => {
            const item = itemByChar.get(tr.dataset.char);
            const key = reviewKey(pack.packId, tr.dataset.char);
            const chk = tr.querySelector('.review-check');
            const noteInput = tr.querySelector('.review-note');
            const hasWarn = tr.classList.contains('row-warning');

            const syncReview = () => {
                const prev = state.reviews[key] || {};
                if (!chk.checked && !noteInput.value.trim() && !prev.selectedIcon) delete state.reviews[key];
                else state.reviews[key] = { ...prev, flagged: chk.checked, flaggedIcon: chk.checked ? getIconSignature(item) : '', note: noteInput.value };
                saveReviews(state.reviews);
                if (!hasWarn) {
                    tr.classList.toggle('row-flagged', chk.checked);
                    tr.classList.toggle('hover:bg-white/[0.03]', !chk.checked);
                }
                renderHeader();
            };

            chk.addEventListener('change', syncReview);
            noteInput.addEventListener('input', () => {
                if (noteInput.value.trim() && !chk.checked) chk.checked = true;
                syncReview();
            });
            tr.querySelectorAll('[data-pick-icon]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const prev = state.reviews[key] || { flagged: true, note: '' };
                    const chosen = btn.dataset.pickIcon;
                    state.reviews[key] = { ...prev, flagged: true, flaggedIcon: getIconSignature(item), selectedIcon: prev.selectedIcon === chosen ? '' : chosen };
                    saveReviews(state.reviews);
                    renderAll();
                });
            });
        });
    }

    function setVisionStatus(msg, isError = false) {
        const box = document.getElementById('visionStatusBox');
        box.textContent = msg;
        box.className = `rounded-xl px-3 py-2 text-xs leading-snug border ${
            isError ? 'bg-rose-500/20 border-rose-400/45 text-rose-200' : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
        }`;
        box.classList.remove('hidden');
    }

    function openVisionModal() {
        document.getElementById('geminiKeyInput').value = loadGeminiKey();
        document.getElementById('visionStatusBox').classList.add('hidden');
        const m = document.getElementById('visionModal');
        m.classList.remove('hidden');
        m.classList.add('flex');
    }

    function closeVisionModal() {
        const m = document.getElementById('visionModal');
        m.classList.add('hidden');
        m.classList.remove('flex');
    }

    function renderAll() { renderHeader(); renderTable(); }

    document.getElementById('searchInput').addEventListener('input', (e) => { state.query = e.target.value; renderTable(); });
    document.getElementById('btnClearSearch').addEventListener('click', () => { state.query = ''; document.getElementById('searchInput').value = ''; renderTable(); });
    document.getElementById('btnCopyMarkdown').addEventListener('click', () => copyMarkdown(getFlaggedEntries(), showToast));
    document.getElementById('btnDownloadSheet').addEventListener('click', async () => {
        const pack = getActivePack();
        if (!pack) return;
        showToast('🖼️ Đang tạo ảnh lưới Contact Sheet...');
        try {
            await downloadContactSheetPng(pack, (msg) => showToast(msg));
            showToast(`✅ Đã tải xuống contact-sheet-${pack.packId}.png!`);
        } catch { showToast('❌ Không thể xuất ảnh lưới PNG.', true); }
    });
    document.getElementById('btnVisionAudit').addEventListener('click', openVisionModal);
    document.getElementById('btnCloseVisionModal').addEventListener('click', closeVisionModal);
    document.getElementById('btnCancelVision').addEventListener('click', closeVisionModal);
    document.getElementById('btnToggleKeyVis').addEventListener('click', () => {
        const inp = document.getElementById('geminiKeyInput');
        inp.type = inp.type === 'password' ? 'text' : 'password';
    });
    document.getElementById('btnClearApiKey').addEventListener('click', () => {
        saveGeminiKey('');
        document.getElementById('geminiKeyInput').value = '';
        setVisionStatus('Đã xóa Gemini API Key khỏi localStorage.');
    });
    document.getElementById('btnRunVision').addEventListener('click', async () => {
        const pack = getActivePack();
        const key = document.getElementById('geminiKeyInput').value.trim();
        if (!key) { setVisionStatus('Vui lòng nhập Gemini API Key trước khi soi.', true); return; }
        saveGeminiKey(key);
        const btn = document.getElementById('btnRunVision');
        btn.disabled = true;
        try {
            const findings = await runGeminiVisionAudit(pack, key, (msg) => setVisionStatus(msg));
            const { cleared } = applyVisionFindings(pack, findings, state.reviews, window.__AUDIT_UTILS__);
            saveReviews(state.reviews);
            renderAll();
            closeVisionModal();
            const clearedNote = cleared > 0 ? ` (đã gỡ ${cleared} cờ AI cũ)` : '';
            showToast(findings.length > 0 ? `🤖 AI phát hiện ${findings.length} mục cần xem lại!${clearedNote}` : `🤖 AI đánh giá toàn bộ icon của gói đều ổn!${clearedNote}`);
        } catch (err) {
            setVisionStatus(err.message || 'Lỗi không xác định khi gọi Gemini API.', true);
        } finally { btn.disabled = false; }
    });
    document.getElementById('btnClearFlags').addEventListener('click', () => {
        const btn = document.getElementById('btnClearFlags');
        if (!state.confirmClearArmed) {
            state.confirmClearArmed = true;
            btn.textContent = '⚠️ Bấm lần nữa để xác nhận xóa';
            setTimeout(() => { state.confirmClearArmed = false; btn.textContent = '🗑️ Xóa toàn bộ đánh dấu'; }, 3500);
            return;
        }
        state.confirmClearArmed = false;
        btn.textContent = '🗑️ Xóa toàn bộ đánh dấu';
        state.reviews = {};
        saveReviews(state.reviews);
        renderAll();
        showToast('🗑️ Đã xóa toàn bộ đánh dấu & ghi chú.');
    });

    renderAll();
    if (autoResolvedCount > 0) showToast(`✨ Đã tự động bỏ tích ${autoResolvedCount} từ đã đổi icon!`);
})();
