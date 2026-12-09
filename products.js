/**
 * ============================================================
 *  PRODUCTS PAGE — data loader & renderer
 *  Called by dashboard.js via window.loadProductsFromDB()
 * ============================================================
 */

const PRODUCTS_STORAGE_KEY = 'inventory_products_table_v1';

function _fmtDate(raw) {
    if (!raw) return '—';
    const d = new Date(raw);
    if (isNaN(d.getTime())) return escapeHtml(String(raw));
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function _cell(v) {
    const s = (v ?? '').toString().trim();
    return escapeHtml(s === '' ? '—' : s);
}

function _attachmentCellHtml(row) {
    // attachments shape: { data: "data:image/jpeg;base64,..." } | array | string | null
    let url = '', name = row.item_name || 'Attachment';
    try {
        const att = row.attachments;
        if (Array.isArray(att) && att.length > 0) {
            url = att[0].data || att[0].url || '';
            name = att[0].name || name;
        } else if (att && typeof att === 'object') {
            url = att.data || att.url || '';
            name = att.name || name;
        } else if (typeof att === 'string' && att) {
            url = att;
        }
    } catch (e) { /* ignore malformed attachments */ }

    if (!url) return '<span class="cell-muted"></span>';

    const isImage = url.startsWith('data:image/') || /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(name);
    if (isImage) {
        return `<img src="${escapeHtml(url)}" class="attachment-thumb"
                     alt="${escapeHtml(name)}" title="${escapeHtml(name)}"
                     onclick="openLightbox(this.src)">`;
    }
    return `<div class="attachment-thumb"
                 style="display:flex; align-items:center; justify-content:center; background:#eff6ff; color:#2563eb; font-size:1.3rem; cursor:pointer;"
                 title="Open ${escapeHtml(name)}"
                 data-url="${escapeHtml(url)}" data-name="${escapeHtml(name)}"
                 onclick="openAttachmentOutside(this.dataset.url, this.dataset.name)">
                <i class="ph ph-file-text"></i>
            </div>`;
}

function _refreshProductFilterDropdowns(data) {
    const nameSel = document.getElementById('products-name-filter');
    const catSel = document.getElementById('products-category-filter');
    const keepSelected = (sel, prev) => { if (sel && prev) sel.value = prev; };

    if (nameSel) {
        const prev = nameSel.value;
        const names = [...new Set(data.map(r => (r.item_name || '').trim()).filter(Boolean))].sort();
        nameSel.innerHTML = '<option value="">All Products</option>' +
            names.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
        keepSelected(nameSel, prev);
    }
    if (catSel) {
        const prev = catSel.value;
        const cats = [...new Set(data.map(r => (r.category || '').trim()).filter(Boolean))].sort();
        catSel.innerHTML = '<option value="">All Categories</option>' +
            cats.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
        keepSelected(catSel, prev);
    }
}

// ── Click-a-cell-to-filter ───────────────────────────────────
// Clicking a Dept/Company, Item Name, Category or Status cell filters the
// table to rows with that same value. Clicking it again clears the filter.

const PRODUCTS_FILTERABLE_COLS = [2, 3, 4, 11]; // Dept/Company | Item Name | Category | Status

function _setProductsChip() {
    const wrap = document.querySelector('#page-products .table-wrapper');
    if (!wrap) return;
    let chip = document.getElementById('products-row-filter-chip');
    const f = window._productsRowFilter;
    if (!f) {
        if (chip) chip.remove();
        return;
    }
    const colName = document.querySelector(`#products-table thead th:nth-child(${f.col + 1})`)?.textContent.trim() || 'Value';
    if (!chip) {
        chip = document.createElement('div');
        chip.id = 'products-row-filter-chip';
        wrap.insertBefore(chip, wrap.firstChild);
    }
    chip.innerHTML = `
        <i class="ph ph-funnel"></i>
        <span><strong>${escapeHtml(colName)}:</strong> ${escapeHtml(f.value)}</span>
        <button type="button" title="Clear row filter" onclick="clearProductsRowFilter()">
            <i class="ph ph-x"></i>
        </button>
    `;
}

function _applyRowFilterHighlight() {
    const tbody = document.getElementById('products-tbody');
    if (!tbody) return;
    const f = window._productsRowFilter;
    tbody.querySelectorAll('td.cell-filter-active').forEach(td => td.classList.remove('cell-filter-active'));
    if (!f) return;
    tbody.querySelectorAll('tr').forEach(tr => {
        if (tr.style.display === 'none') return;
        const td = tr.cells[f.col];
        const tdVal = (f.col === 11 ? td?.querySelector('.badge')?.textContent : td?.textContent) || '';
        if (tdVal.trim().toLowerCase() === f.value.toLowerCase()) td?.classList.add('cell-filter-active');
    });
}

function handleProductsCellFilter(e) {
    const td = e.target.closest('td.cell-filterable');
    if (!td || e.target.closest('button')) return;
    const tr = td.closest('tr');
    if (!tr || !tr._productData) return;
    const col = PRODUCTS_FILTERABLE_COLS.indexOf(Array.from(tr.cells).indexOf(td));
    if (col === -1) return;
    const realCol = PRODUCTS_FILTERABLE_COLS[col];
    const value = (realCol === 11 ? td.querySelector('.badge')?.textContent : td.textContent)?.trim();
    if (!value || value === '—') return;

    if (window._productsRowFilter && window._productsRowFilter.col === realCol &&
        window._productsRowFilter.value.toLowerCase() === value.toLowerCase()) {
        clearProductsRowFilter();
    } else {
        window._productsRowFilter = { col: realCol, value };
        _setProductsChip();
        if (typeof filterProducts === 'function') filterProducts();
        _applyRowFilterHighlight();
    }
}
window.handleProductsCellFilter = handleProductsCellFilter;

function clearProductsRowFilter() {
    window._productsRowFilter = null;
    _setProductsChip();
    if (typeof filterProducts === 'function') filterProducts();
    _applyRowFilterHighlight();
}
window.clearProductsRowFilter = clearProductsRowFilter;

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('products-tbody')?.addEventListener('click', handleProductsCellFilter);
});
window._productsRowFilter = null;

// ── Linked product selector & Stock ID auto-generation ──────
// These were referenced by dashboard.js / index.html but never implemented:
// the "Select Product" dropdown stayed empty and Stock IDs were never
// generated. Stock ID format matches existing data: YYMMDD-#### (e.g. 261020-0001).

function _nextStockIdForToday() {
    const now = new Date();
    const prefix = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-`;

    // Tag namespace is shared by products and product_stock records
    const used = new Set(window._generatedStockIds || []);
    const collect = arr => (Array.isArray(arr) ? arr : []).forEach(r => {
        const tag = (r.client_tag_number || r.stock_id || '').toString().trim();
        if (tag.startsWith(prefix)) used.add(tag);
    });
    collect(window._allMasterProducts);
    collect(window._cachedProductStock);

    let seq = 1;
    while (used.has(prefix + String(seq).padStart(4, '0'))) seq++;
    const id = prefix + String(seq).padStart(4, '0');
    window._generatedStockIds = window._generatedStockIds || [];
    window._generatedStockIds.push(id);
    return id;
}

function autoGenerateFullPageStockId() {
    const el = document.getElementById('full-stock-id');
    const id = _nextStockIdForToday();
    if (el) el.value = id;
    return id;
}
window.autoGenerateFullPageStockId = autoGenerateFullPageStockId;

function autoGenerateCurrentProductId() {
    const el = document.getElementById('stk-stock-id');
    const id = _nextStockIdForToday();
    if (el) el.value = id;
    return id;
}
window.autoGenerateCurrentProductId = autoGenerateCurrentProductId;

async function populateLinkedProductDropdowns() {
    // Ensure we have the master product list
    if (!Array.isArray(window._allMasterProducts) || window._allMasterProducts.length === 0) {
        if (typeof sbSelectAll === 'function') {
            const { data, error } = await sbSelectAll(window.PRODUCTS_TABLE || 'products');
            if (!error && Array.isArray(data)) window._allMasterProducts = data;
        }
    }
    const products = Array.isArray(window._allMasterProducts) ? window._allMasterProducts : [];

    document.querySelectorAll('select.linked-product-select').forEach(sel => {
        const prev = sel.value;
        const placeholder = sel.options[0]; // keep each select's own placeholder text
        sel.innerHTML = '';
        if (placeholder) { placeholder.selected = (prev === ''); sel.appendChild(placeholder); }
        products.forEach(p => {
            const tag = (p.client_tag_number || '').toString().trim();
            const name = (p.item_name || '').toString().trim();
            const label = tag ? `${tag} — ${name}` : (name || `Product #${p.product_id}`);
            sel.appendChild(new Option(label, String(p.product_id)));
        });
        if (prev && products.some(p => String(p.product_id) === prev)) sel.value = prev;
    });
}
window.populateLinkedProductDropdowns = populateLinkedProductDropdowns;

function onLinkedProductSelect(sel, stockIdId, nameId, categoryId) {
    const id = typeof _parseLinkedProductId === 'function' ? _parseLinkedProductId(sel?.value) : parseInt(sel?.value, 10);
    const p = (id != null && !isNaN(id))
        ? (window._allMasterProducts || []).find(x => String(x.product_id) === String(id))
        : null;
    const set = (fid, v) => { const el = document.getElementById(fid); if (el) el.value = v || ''; };
    const setFieldState = (fid, readOnly) => {
        const el = document.getElementById(fid);
        if (!el) return;
        el.readOnly = readOnly;
        el.style.backgroundColor = readOnly ? '#f1f5f9' : '';
        el.style.cursor = readOnly ? 'not-allowed' : '';
    };

    if (p) {
        // Existing product: reuse its Client Tag so stock merges into the same record
        set(stockIdId, p.client_tag_number);
        set(nameId, p.item_name);
        set(categoryId, p.category);
        setFieldState(nameId, true);
        setFieldState(categoryId, true);
    } else if (!sel?.value) {
        // Placeholder re-selected: clear the auto-filled fields
        set(stockIdId, '');
        set(nameId, '');
        set(categoryId, '');
        setFieldState(nameId, false);
        setFieldState(categoryId, false);
    }

    if (stockIdId === 'si-stock-id') {
        const siQty = document.getElementById('si-qty-in');
        if (siQty) delete siQty.dataset.available;
        if (typeof window.autoCalculateStockInBalance === 'function') window.autoCalculateStockInBalance();
    } else if (stockIdId === 'so-stock-id') {
        const soQty = document.getElementById('so-qty-out');
        if (soQty) delete soQty.dataset.available;
        if (typeof window.autoCalculateStockOutBalance === 'function') window.autoCalculateStockOutBalance();
    }
}
window.onLinkedProductSelect = onLinkedProductSelect;

async function loadProductsFromDB() {
    if (typeof sbSelectAll !== 'function') return;
    const tbody = document.getElementById('products-tbody');
    if (!tbody) return;

    const { data, error } = await sbSelectAll(window.PRODUCTS_TABLE || 'products');
    if (error) { console.warn('loadProductsFromDB error:', error); return; }
    const products = data || [];

    // Master list used by dashboard stats, stock-row matching and dropdowns
    window._allMasterProducts = products;

    tbody.innerHTML = '';
    const emptyEl = document.getElementById('products-empty');

    if (products.length === 0) {
        if (emptyEl) emptyEl.classList.remove('hidden');
        saveTableToStorage('products-tbody', PRODUCTS_STORAGE_KEY);
        return;
    }

    if (emptyEl) emptyEl.classList.add('hidden');

    products.forEach(row => {
        const tr = document.createElement('tr');
        tr.dataset.productId = row.product_id || '';
        tr.dataset.dateReceived = row.date_received || '';
        tr.dataset.createdAt = row.created_at || '';
        tr._productData = row;

        // Column order must match the <th>s in index.html (16 columns):
        // Product ID | Client Tag | Dept/Company | Item Name | Category | Brand/Model |
        // Product No. | Serial No. | Date Received | Issued DO | Support Expiry | Status |
        // Description | Remarks | Attachment | Actions
        const filterable = c => PRODUCTS_FILTERABLE_COLS.includes(c) ? ' cell-filterable' : '';
        const rawTag = (row.client_tag_number || '').toString().trim();
        const isAutoProdId = /^\d{6}-\d{4}$/.test(rawTag);
        const displayProductId = isAutoProdId ? rawTag : (row.product_id ?? rawTag);
        const displayClientTag = isAutoProdId ? '' : rawTag;
        tr.innerHTML = `
            <td class="cell-bold">${_cell(displayProductId)}</td>
            <td class="cell-muted">${_cell(displayClientTag)}</td>
            <td class="cell-muted${filterable(2)}" title="Click to filter by this value">${_cell(row.project)}</td>
            <td class="cell-bold${filterable(3)}" title="Click to filter by this value">${_cell(row.item_name)}</td>
            <td class="cell-muted${filterable(4)}" title="Click to filter by this value">${_cell(row.category)}</td>
            <td class="cell-muted">—</td>
            <td class="cell-muted">—</td>
            <td class="cell-muted">${_cell(row.serial_number)}</td>
            <td class="cell-muted">${_fmtDate(row.date_received)}</td>
            <td class="cell-muted">${_cell(row.issued_do)}</td>
            <td class="cell-muted">${_cell(row.warranty_description)}</td>
            <td class="cell-filterable" title="Click to filter by this status">${getProductStatusBadge(row.status)}</td>
            <td class="cell-muted">—</td>
            <td class="cell-muted">${_cell(row.remarks)}</td>
            <td>${_attachmentCellHtml(row)}</td>
            <td><button class="dots-btn" title="Edit product" onclick="editProductRow(this)"><i class="ph ph-dots-three"></i></button></td>
        `;
        tbody.appendChild(tr);
    });

    saveTableToStorage('products-tbody', PRODUCTS_STORAGE_KEY);
    _refreshProductFilterDropdowns(products);
    // Keep "Select Product" dropdowns (add record / stock in / adjustments) in sync
    if (typeof populateLinkedProductDropdowns === 'function') populateLinkedProductDropdowns();

    // Re-apply any active filters (e.g. pending filter set from dashboard stat card)
    if (typeof filterProducts === 'function') filterProducts();
    _applyRowFilterHighlight();
    _setProductsChip();

    if (typeof updateDashboardStats === 'function') updateDashboardStats();
}
window.loadProductsFromDB = loadProductsFromDB;
