

function getElementValue(id, fallback = '') {
    const element = document.getElementById(id);
    return element ? String(element.value ?? fallback).trim() : fallback;
}

function toInteger(value, fallback = 0) {
    const number = Number.parseInt(String(value ?? '').replace(/,/g, '').trim(), 10);
    return Number.isFinite(number) ? number : fallback;
}

function toNumber(value, fallback = 0) {
    const number = Number.parseFloat(String(value ?? '').replace(/,/g, '').trim());
    return Number.isFinite(number) ? number : fallback;
}

function parseDateToYMD(raw) {
    if (!raw) return null;
    const value = String(raw).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;

    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
window.parseDateToYMD = parseDateToYMD;

function formatChartLabel(label, maxLength = 20) {
    if (Array.isArray(label)) return label.map(part => formatChartLabel(part, maxLength));
    const value = String(label ?? '');
    return value.length > maxLength ? `${value.slice(0, maxLength - 2)}...` : value;
}



function navigateToPage(target) {
    const navItems = document.querySelectorAll('.nav-item[data-page]');
    const pages = document.querySelectorAll('.page');
    const mainContent = document.querySelector('.main-content');

    navItems.forEach(n => n.classList.remove('active'));
    pages.forEach(p => p.classList.remove('active'));
    mainContent?.classList.toggle('main-content--profile', target === 'profile');

    const targetNav = document.querySelector(`.nav-item[data-page="${target}"]`);
    if (targetNav) targetNav.classList.add('active');

    const targetPage = document.getElementById('page-' + target);
    if (targetPage) {
        targetPage.classList.add('active');


        if (target === 'dashboard') {
            loadAllDataFromDB();
            setTimeout(async () => { await initDashboardCharts(); }, 60);
        } else if (target === 'reports') {
            setTimeout(() => {
                switchReportTab(_currentReportTab || 'current-stock');
            }, 50);
            loadAllDataFromDB().then(() => {
                setTimeout(() => {
                    switchReportTab(_currentReportTab || 'current-stock');
                }, 50);
            });
        } else if (target === 'products' && typeof window.loadProductsFromDB === 'function') {
            window.loadProductsFromDB();
        } else if (target === 'product-stock') {
            loadProductStockFromDB();
        } else if (target === 'stock-in') {
            loadStockInFromDB();
        } else if (target === 'stock-out') {
            loadStockOutFromDB();
        } else if (target === 'adjustments') {
            loadAdjustmentsFromDB();
        } else if (['add-record'].includes(target)) {
            if (typeof window.populateLinkedProductDropdowns === 'function') {
                window.populateLinkedProductDropdowns();
            }
            if (typeof window.autoGenerateFullPageStockId === 'function') {
                window.autoGenerateFullPageStockId();
            }
        }
    }
}
window.navigateToPage = navigateToPage;
window._dashboardNavigate = navigateToPage;

function toggleStockSubmenu() {
    const submenu = document.getElementById('stock-submenu');
    const toggle = document.querySelector('.nav-group-toggle');
    if (!submenu || !toggle) return;

    const expanded = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!expanded));
    submenu.classList.toggle('hidden', expanded);
}
window.toggleStockSubmenu = toggleStockSubmenu;

window._pendingStockFilter = null;

function _applyPendingStockFilter() {
    if (!window._pendingStockFilter) return;
    const { status } = window._pendingStockFilter;
    window._pendingStockFilter = null;

    const filterEl = document.getElementById('stock-status-filter');
    if (!filterEl) return;

    // Clear all other filters so only the intended status is active
    const searchEl = document.getElementById('stock-search');
    const nameEl = document.getElementById('stock-name-filter');
    const catEl = document.getElementById('stock-category-filter');
    const fromEl = document.getElementById('stock-from-date');
    const toEl = document.getElementById('stock-to-date');
    if (searchEl) searchEl.value = '';
    if (nameEl) nameEl.value = '';
    if (catEl) catEl.value = '';
    if (fromEl) fromEl.value = '';
    if (toEl) toEl.value = '';

    filterEl.value = status;
    if (typeof window.filterStock === 'function') {
        window.filterStock();
    }
}
window._applyPendingStockFilter = _applyPendingStockFilter;

function openDashboardLowStockAlerts() {
    // Set the pending filter BEFORE navigating so loadProductStockFromDB picks it up
    window._pendingStockFilter = { status: 'Low Stock' };
    navigateToPage('product-stock');
}
window.openDashboardLowStockAlerts = openDashboardLowStockAlerts;


document.addEventListener('DOMContentLoaded', () => {
    const navItems = document.querySelectorAll('.nav-item[data-page]');
    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const target = item.getAttribute('data-page');
            if (target) navigateToPage(target);
        });
    });


    loadAllMovementTables();


    loadAllDataFromDB();


    if (typeof window.loadProductsFromDB === 'function') {
        window.loadProductsFromDB();
    } else {
        setTimeout(() => {
            if (typeof window.loadProductsFromDB === 'function') {
                window.loadProductsFromDB();
            }
        }, 300);
    }


    const dashPage = document.getElementById('page-dashboard');
    if (dashPage && dashPage.classList.contains('active')) {
        setTimeout(async () => { await initDashboardCharts(); }, 80);
    }
    const repPage = document.getElementById('page-reports');
    if (repPage && repPage.classList.contains('active')) {
        setTimeout(() => { if (typeof window.switchReportTab === 'function') window.switchReportTab(_currentReportTab || 'current-stock'); }, 80);
    }
});


window.addEventListener('load', () => {
    if (!_dashMovementChart || !_dashCategoryChart) {
        const dashPage = document.getElementById('page-dashboard');
        if (dashPage && dashPage.classList.contains('active')) {
            setTimeout(async () => { await initDashboardCharts(); }, 100);
        }
    }
    const repPage = document.getElementById('page-reports');
    if (repPage && repPage.classList.contains('active')) {
        if (!_barChart || !_donutChart) {
            setTimeout(() => { if (typeof window.switchReportTab === 'function') window.switchReportTab(_currentReportTab || 'current-stock'); }, 100);
        }
    }
});




function saveTableToStorage(tbodyId, storageKey) {
    const tbody = document.getElementById(tbodyId);
    if (!tbody) return;
    try {
        localStorage.setItem(storageKey, tbody.innerHTML);
    } catch (e) { }
}

function loadTableFromStorage(tbodyId, storageKey) {
    const tbody = document.getElementById(tbodyId);
    if (!tbody) return;
    try {
        const saved = localStorage.getItem(storageKey);
        if (saved && saved.trim()) {
            tbody.innerHTML = saved;

            const seen = new Set();
            Array.from(tbody.querySelectorAll('tr')).forEach(r => {
                const sid = (tbodyId === 'stock-out-tbody' || tbodyId === 'stock-tbody' || tbodyId === 'adj-tbody')
                    ? (r.cells[0]?.textContent.trim().toLowerCase() || '')
                    : '';
                const rowKey = sid || r.dataset.id || (
                    (r.cells[0]?.textContent.trim() || '') + '_' +
                    (r.cells[5]?.textContent.trim() || r.cells[4]?.textContent.trim() || r.cells[3]?.textContent.trim() || '')
                );
                if (rowKey && seen.has(rowKey)) {
                    r.remove();
                } else if (rowKey) {
                    seen.add(rowKey);
                }
            });
        }
    } catch (e) { }
}

function saveAllMovementTables() {
    saveTableToStorage('stock-in-tbody', 'inventory_stock_in_table_v3');
    saveTableToStorage('stock-out-tbody', 'inventory_stock_out_table_v3');
    saveTableToStorage('adj-tbody', 'inventory_adj_table_v3');
    saveTableToStorage('stock-tbody', 'inventory_stock_table_v3');
}
window.saveAllMovementTables = saveAllMovementTables;

function loadAllMovementTables() {
    loadTableFromStorage('stock-in-tbody', 'inventory_stock_in_table_v3');
    loadTableFromStorage('stock-out-tbody', 'inventory_stock_out_table_v3');
    loadTableFromStorage('adj-tbody', 'inventory_adj_table_v3');
    loadTableFromStorage('stock-tbody', 'inventory_stock_table_v3');
}
window.loadAllMovementTables = loadAllMovementTables;

function updateDashboardStats() {
    const setStat = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
    };

    const stockRows = Array.from(document.querySelectorAll('#stock-tbody tr')).filter(r => {
        const name = r.cells[1]?.textContent.trim();
        return name && name !== '' && name !== '-';
    });


    let totalStockIn = 0;
    stockRows.forEach(tr => {
        const qtyInCell = tr.cells[3]; // Qty In is column 3 on Product Stock
        if (qtyInCell) {
            totalStockIn += parseInt(qtyInCell.textContent.replace(/,/g, '').trim(), 10) || 0;
        }
    });


    let totalStockOut = 0;
    const stockOutRows = Array.from(document.querySelectorAll('#stock-out-tbody tr')).filter(r => {
        const name = r.cells[1]?.textContent.trim();
        return name && name !== '' && name !== '-';
    });

    if (stockOutRows.length > 0) {
        stockOutRows.forEach(tr => {
            const qtyOutCell = tr.cells[3]; // Qty Out on Stock Out table
            if (qtyOutCell) {
                totalStockOut += parseInt(qtyOutCell.textContent.replace(/,/g, '').trim(), 10) || 0;
            }
        });
    } else {
        stockRows.forEach(tr => {
            const qtyOutCell = tr.cells[4]; // Qty Out on Product Stock table
            if (qtyOutCell) {
                totalStockOut += parseInt(qtyOutCell.textContent.replace(/,/g, '').trim(), 10) || 0;
            }
        });
    }


    let lowStockCount = 0;
    let totalBalance = 0;
    stockRows.forEach(tr => {
        const balCell = tr.cells[5];
        const statusCell = tr.cells[7];
        const bal = balCell ? (parseInt(balCell.textContent.replace(/,/g, '').trim(), 10) || 0) : 0;
        const statusText = statusCell ? statusCell.textContent.toLowerCase() : '';
        totalBalance += bal;

        const qtyInCell = tr.cells[3];
        const qtyIn = qtyInCell ? (parseInt(qtyInCell.textContent.replace(/,/g, '').trim(), 10) || 0) : 0;

        if (qtyInCell) {
            const isLowBalance = qtyIn > 0 && ((bal / qtyIn) * 100 <= 15);
            qtyInCell.classList.toggle('qty-in-low', isLowBalance);
        }

        if (bal <= 0 || statusText.includes('out')) {

        } else if (statusText.includes('low') || (qtyIn > 0 ? (bal / qtyIn) * 100 < 15 : bal <= 15)) {
            lowStockCount++;
        }
    });
    setStat('dash-low-stock', lowStockCount.toString());

    let totalProducts = 0;
    if (Array.isArray(window._allMasterProducts) && window._allMasterProducts.length > 0) {
        totalProducts = window._allMasterProducts.length;
    } else {
        const prodRows = document.querySelectorAll('#products-tbody tr[data-product-id]');
        if (prodRows.length > 0) {
            totalProducts = prodRows.length;
        } else {
            totalProducts = stockRows.length;
        }
    }

    setStat('dash-stock-in', totalStockIn.toLocaleString());
    setStat('dash-stock-out', totalStockOut.toLocaleString());
    setStat('dash-total-products', totalProducts.toLocaleString());
    setStat('dash-low-stock', lowStockCount.toString());
    let totalValue = 0;
    stockRows.forEach(tr => {
        const costCell = tr.cells[6]; // product_stock Cost column
        if (costCell) {
            totalValue += parseFloat(costCell.textContent.replace(/[^0-9.]/g, '')) || 0;
        }
    });
    setStat('dash-total-value', totalValue > 0 ? `BND ${totalValue.toLocaleString()}` : `${totalBalance.toLocaleString()} units`);

    // 6. Update Movement Chart live data if initialized
    if (typeof renderDashboardMovementChart === 'function') {
        renderDashboardMovementChart();
    }


    renderDashboardRecentActivity();
    renderDashboardProductStatus();
}
window.updateDashboardStats = updateDashboardStats;

function renderDashboardRecentActivity() {
    const listEl = document.getElementById('dash-recent-activity-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    const logs = Array.isArray(_auditLogs) && _auditLogs.length > 0
        ? _auditLogs.slice(0, 6)
        : [];

    if (logs.length === 0) {
        listEl.innerHTML = '<div style="text-align:center;padding:24px;color:#94a3b8;font-size:0.85rem;">No recent activities logged yet.</div>';
        return;
    }

    logs.forEach(log => {
        const badgeClass = log.module === 'Stock In' ? 'badge-in'
            : log.module === 'Stock Out' ? 'badge-out'
                : log.module === 'Adjustments' ? 'badge-adj'
                    : 'badge-in';

        const item = document.createElement('div');
        item.className = 'activity-item activity-item--clickable';
        item.tabIndex = 0;
        item.title = 'Open this activity';
        item.addEventListener('click', () => openDashboardActivity(log));
        item.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                openDashboardActivity(log);
            }
        });
        item.innerHTML = `
            <div class="activity-left">
                <div class="activity-name">${escapeHtml(log.recordName || log.module || 'Inventory Record')}</div>
                <div class="activity-meta">${escapeHtml(log.recordId ? log.recordId + '  ' : '')}${escapeHtml(log.timestamp)}  ${escapeHtml(log.user || 'Admin')}</div>
            </div>
            <div class="activity-right">
                <span class="badge ${badgeClass}">${escapeHtml(log.module || log.action)}</span>
            </div>
        `;
        listEl.appendChild(item);
    });
}
window.renderDashboardRecentActivity = renderDashboardRecentActivity;

function openDashboardActivity(log) {
    const pageByModule = {
        Products: 'products',
        'Product Stock': 'product-stock',
        'Stock Record': 'product-stock',
        'Stock In': 'stock-in',
        'Stock Out': 'stock-out',
        Adjustments: 'adjustments'
    };
    const page = pageByModule[log?.module] || 'audit-trail';
    navigateToPage(page);

    const searchByPage = {
        products: 'products-search',
        'product-stock': 'stock-search',
        'stock-in': 'stock-in-search',
        'stock-out': 'stock-out-search',
        adjustments: 'adj-search'
    };
    const searchId = searchByPage[page];
    const search = document.getElementById(searchId);
    if (search && log?.recordId) {
        search.value = log.recordId;
        const filterByPage = {
            products: window.filterProducts,
            'product-stock': window.filterStock,
            'stock-in': window.filterStockIn,
            'stock-out': window.filterStockOut,
            adjustments: window.filterAdjustments
        };
        filterByPage[page]?.();
    }
}
window.openDashboardActivity = openDashboardActivity;


if (typeof window.getProductStatusBadge !== 'function') {
    window.getProductStatusBadge = function getProductStatusBadge(status) {
        let s = String(status ?? 'In Stock').trim() || 'In Stock';
        const lower = s.toLowerCase();
        if (lower === 'available') s = 'In Stock';
        if (lower === 'in stock' || lower === 'available') {
            return `<span class="badge badge-in">${escapeHtml(s)}</span>`;
        } else if (lower === 'low stock') {
            return `<span class="badge badge-low">${escapeHtml(s)}</span>`;
        } else if (lower === 'out of stock') {
            return `<span class="badge badge-out">${escapeHtml(s)}</span>`;
        } else if (lower === 'delivered to hq') {
            return `<span class="badge" style="background:#ede9fe;color:#6d28d9;border:1px solid #ddd6fe;">${escapeHtml(s)}</span>`;
        } else if (lower === 'issued') {
            return `<span class="badge" style="background:#fef3c7;color:#b45309;border:1px solid #fde68a;">${escapeHtml(s)}</span>`;
        } else if (lower === 'under repair') {
            return `<span class="badge" style="background:#fee2e2;color:#b91c1c;border:1px solid #fecaca;">${escapeHtml(s)}</span>`;
        } else {
            return `<span class="badge" style="background:#f1f5f9;color:#475569;border:1px solid #e2e8f0;">${escapeHtml(s)}</span>`;
        }
    };
}


/**
 * Compute stock status from balance, but PRESERVE manual statuses.
 * Manual statuses (Delivered to Site, Delivered to HQ, Under Repair) are never overwritten by balance calc.
 * Only auto-statuses (In Stock, Low Stock, Out of Stock) are recomputed from balance.
 *
 * @param {number} balance
 * @param {string} existingStatus - current status stored in DB or DOM
 * @returns {string}
 */
function normalizeStatus(value) {
    if (value === null || value === undefined) return '';
    const raw = String(value).trim();
    if (!raw) return '';
    const lower = raw.toLowerCase();
    if (lower === 'available' || lower === 'in stock') return 'In Stock';
    if (lower === 'low stock') return 'Low Stock';
    if (lower === 'out of stock') return 'Out of Stock';
    if (lower === 'under repair') return 'Under Repair';
    if (lower === 'delivered to site') return 'Delivered to Site';
    if (lower === 'delivered to hq') return 'Delivered to HQ';
    if (lower === 'issued') return 'Issued';
    return raw;
}
window.normalizeStatus = normalizeStatus;

/**
 * Returns true for statuses that are manually set and must NOT
 * be overridden by balance recalculation.
 */
function isManualStatus(status) {
    const s = String(status || '').trim().toLowerCase();
    return s === 'delivered to site' || s === 'delivered to hq' || s === 'under repair';
}
window.isManualStatus = isManualStatus;

function computeStockStatus(balance, existingStatus = '', totalQty = 0) {
    const currentStatus = normalizeStatus(existingStatus);
    // Preserve manual statuses — never overwrite with balance-derived values
    if (currentStatus && isManualStatus(currentStatus)) return currentStatus;
    // Auto-statuses (In Stock, Low Stock, Out of Stock) are always recomputed from balance
    const numericBalance = Math.max(0, toInteger(balance));
    if (numericBalance <= 0) return 'Out of Stock';

    const total = Math.max(0, toInteger(totalQty));
    if (total > 0) {
        const percent = (numericBalance / total) * 100;
        return percent < 15 ? 'Low Stock' : 'In Stock';
    }

    // Fallback if total quantity is not known
    return numericBalance <= 15 ? 'Low Stock' : 'In Stock';
}
window.computeStockStatus = computeStockStatus;

function resolveEffectiveStatus(balance, savedStatus = '', totalQty = 0) {
    const explicit = normalizeStatus(savedStatus);
    // Keep manual statuses as-is; recompute all others from balance
    if (explicit && isManualStatus(explicit)) return explicit;
    return computeStockStatus(balance, '', totalQty);
}
window.resolveEffectiveStatus = resolveEffectiveStatus;



function renderDashboardProductStatus() {
    const listEl = document.getElementById('dash-product-status-list');
    if (!listEl) return;

    const stockRows = Array.from(document.querySelectorAll('#stock-tbody tr')).filter(r => {
        const name = r.cells[1]?.textContent.trim();
        return name && name !== '' && name !== '-';
    });

    let inStock = 0;
    let lowStock = 0;
    let outOfStock = 0;
    let underRepair = 0;
    let issued = 0;
    let disposed = 0;

    stockRows.forEach(tr => {
        const balCell = tr.cells[5];
        const statusCell = tr.cells[7];
        const bal = balCell ? (parseInt(balCell.textContent.replace(/,/g, '').trim(), 10) || 0) : 0;
        const statusText = statusCell ? statusCell.textContent.toLowerCase() : '';

        const qtyIn = tr.cells[3] ? (parseInt(tr.cells[3].textContent.replace(/,/g, '').trim(), 10) || 0) : 0;
        if (statusText.includes('repair')) {
            underRepair++;
        } else if (statusText.includes('issued')) {
            issued++;
        } else if (statusText.includes('disposed')) {
            disposed++;
        } else if (bal <= 0 || statusText.includes('out')) {
            outOfStock++;
        } else if (statusText.includes('low') || (qtyIn > 0 ? (bal / qtyIn) * 100 < 15 : bal <= 15)) {
            lowStock++;
        } else {
            inStock++;
        }
    });

    let html = `
        <div class="activity-item activity-item--clickable" onclick="openProductStatusFilter('In Stock')" title="Filter by In Stock" style="cursor:pointer;">
            <div class="activity-left">
                <div class="activity-name">In Stock</div>
                <div class="activity-meta">${inStock} ${inStock === 1 ? 'item' : 'items'}</div>
            </div>
            <div class="activity-right">
                <span class="badge badge-in">Normal</span>
            </div>
        </div>
        <div class="activity-item activity-item--clickable" onclick="openProductStatusFilter('Low Stock')" title="Filter by Low Stock" style="cursor:pointer;">
            <div class="activity-left">
                <div class="activity-name">Low Stock</div>
                <div class="activity-meta">${lowStock} ${lowStock === 1 ? 'item' : 'items'}</div>
            </div>
            <div class="activity-right">
                <span class="badge badge-low">Alert</span>
            </div>
        </div>
        <div class="activity-item activity-item--clickable" onclick="openProductStatusFilter('Out of Stock')" title="Filter by Out of Stock" style="cursor:pointer;">
            <div class="activity-left">
                <div class="activity-name">Out of Stock</div>
                <div class="activity-meta">${outOfStock} ${outOfStock === 1 ? 'item' : 'items'}</div>
            </div>
            <div class="activity-right">
                <span class="badge badge-out">Critical</span>
            </div>
        </div>
    `;
    if (underRepair > 0) {
        html += `
        <div class="activity-item activity-item--clickable" onclick="openProductStatusFilter('Under Repair')" title="Filter by Under Repair" style="cursor:pointer;">
            <div class="activity-left">
                <div class="activity-name">Under Repair</div>
                <div class="activity-meta">${underRepair} ${underRepair === 1 ? 'item' : 'items'}</div>
            </div>
            <div class="activity-right">
                <span class="badge" style="background:#fee2e2;color:#b91c1c;border:1px solid #fecaca;">Repair</span>
            </div>
        </div>`;
    }
    if (issued > 0) {
        html += `
        <div class="activity-item activity-item--clickable" onclick="openProductStatusFilter('Issued')" title="Filter by Issued" style="cursor:pointer;">
            <div class="activity-left">
                <div class="activity-name">Issued</div>
                <div class="activity-meta">${issued} ${issued === 1 ? 'item' : 'items'}</div>
            </div>
            <div class="activity-right">
                <span class="badge" style="background:#fef3c7;color:#b45309;border:1px solid #fde68a;">Issued</span>
            </div>
        </div>`;
    }
    if (disposed > 0) {
        html += `
        <div class="activity-item activity-item--clickable" onclick="openProductStatusFilter('Disposed')" title="Filter by Disposed" style="cursor:pointer;">
            <div class="activity-left">
                <div class="activity-name">Disposed</div>
                <div class="activity-meta">${disposed} ${disposed === 1 ? 'item' : 'items'}</div>
            </div>
            <div class="activity-right">
                <span class="badge badge-out">Disposed</span>
            </div>
        </div>`;
    }
    listEl.innerHTML = html;
}
window.renderDashboardProductStatus = renderDashboardProductStatus;

function openProductStatusFilter(status) {
    navigateToPage('product-stock');
    setTimeout(() => {
        const filterEl = document.getElementById('stock-status-filter');
        if (filterEl) {
            filterEl.value = status;
            if (typeof window.filterStock === 'function') {
                window.filterStock();
            }
        }
    }, 80);
}
window.openProductStatusFilter = openProductStatusFilter;


// ======== FULL PAGE & MODAL ADD RECORD HANDLERS ========

const MAX_ATTACHMENT_SIZE = 2 * 1024 * 1024; // 2 MB (2,097,152 bytes)
window.MAX_ATTACHMENT_SIZE = MAX_ATTACHMENT_SIZE;

/**
 * Validates that an uploaded attachment does not exceed the 2 MB limit.
 * @param {File} file 
 * @returns {boolean} true if valid, false if oversized
 */
function validateAttachmentFileSize(file) {
    if (!file) return true;
    if (file.size > MAX_ATTACHMENT_SIZE) {
        const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
        alert(`Attachment exceeds the maximum allowed size of 2 MB.\n\nFile: "${file.name}"\nSize: ${sizeMb} MB\n\nPlease select an attachment smaller than 2 MB.`);
        return false;
    }
    return true;
}
window.validateAttachmentFileSize = validateAttachmentFileSize;

let _fullPageAttachmentBase64 = null;
let _fullPageAttachmentName = '';

function handleFileSelected(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    if (!validateAttachmentFileSize(file)) {
        e.target.value = '';
        const prev = document.getElementById('attachment-preview');
        if (prev) { prev.style.display = 'none'; prev.textContent = ''; }
        _fullPageAttachmentBase64 = null;
        _fullPageAttachmentName = '';
        return;
    }

    _fullPageAttachmentName = file.name;
    const reader = new FileReader();
    reader.onload = evt => {
        _fullPageAttachmentBase64 = evt.target.result;
        const prev = document.getElementById('attachment-preview');
        if (prev) {
            prev.style.display = 'block';
            prev.textContent = `Attached: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
        }
    };
    reader.readAsDataURL(file);
}
window.handleFileSelected = handleFileSelected;

function handleEditFileSelected(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    if (!validateAttachmentFileSize(file)) {
        e.target.value = '';
        const prev = document.getElementById('ep-attachment-preview');
        if (prev) { prev.style.display = 'none'; prev.textContent = ''; }
        return;
    }

    const reader = new FileReader();
    reader.onload = evt => {
        window._editProductAttachmentBase64 = evt.target.result;
        window._editProductAttachmentName = file.name;
        const prev = document.getElementById('ep-attachment-preview');
        if (prev) {
            prev.style.display = 'block';
            prev.textContent = `Attached: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
        }
    };
    reader.readAsDataURL(file);
}
window.handleEditFileSelected = handleEditFileSelected;

function _parseLinkedProductId(val) {
    if (!val) return null;
    const num = parseInt(val, 10);
    return isNaN(num) ? null : num;
}

function _requireDbSuccess(result, operation) {
    if (result?.error) {
        const message = result.error.message || JSON.stringify(result.error);
        throw new Error(`${operation}: ${message}`);
    }
    return result;
}

async function saveFullPageRecord() {
    const category = getElementValue('full-category');
    const productName = getElementValue('full-product-name');
    const linkedSelect = document.getElementById('full-linked-product');
    const linkedProductId = _parseLinkedProductId(linkedSelect?.value);

    // Resolve Stock ID: prefer what was pre-filled into the field (from linked-product select or auto-gen),
    // then fall back to auto-generate, then a timestamp-based unique fallback.
    let stockId = getElementValue('full-stock-id');
    if (!stockId && typeof window.autoGenerateFullPageStockId === 'function') {
        stockId = window.autoGenerateFullPageStockId();
    }
    if (!stockId) {
        const fallbackNow = new Date();
        const yy = fallbackNow.getFullYear().toString().slice(2);
        const mm = String(fallbackNow.getMonth() + 1).padStart(2, '0');
        const dd = String(fallbackNow.getDate()).padStart(2, '0');
        stockId = `${yy}${mm}${dd}-${Date.now().toString().slice(-4)}`;
    }

    if (!productName || !category) {
        alert('Please fill in Product Name and Category.');
        return;
    }

    // Calculate balance from inputs
    const qtyIn = Math.max(0, toInteger(document.getElementById('full-qty-in')?.value));
    const qtyOut = Math.max(0, toInteger(document.getElementById('full-qty-out')?.value));
    const balance = Math.max(0, qtyIn - qtyOut);
    const status = computeStockStatus(balance, '');
    const badgeClass = status === 'In Stock' ? 'badge-in' : status === 'Low Stock' ? 'badge-low' : 'badge-out';
    const now = new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

    const attachHtml = _buildAttachmentCellHtml(_fullPageAttachmentBase64, _fullPageAttachmentName);

    // Persist to Supabase product_stock table.
    let insertedId = null;
    if (typeof sbInsert === 'function') {
        try {
            const res = await sbInsert(PRODUCT_STOCK_TABLE, {
                stock_id: stockId,
                product_name: productName,
                category: category,
                qty_in: qtyIn,
                qty_out: qtyOut,
                status: status,
                attachment_id: _fullPageAttachmentBase64 ? JSON.stringify({ name: _fullPageAttachmentName, data: _fullPageAttachmentBase64 }) : null,
                product_id: linkedProductId || null
            });
            if (res?.data) insertedId = res.data.id;
            if (res?.error) {
                console.warn('Product Stock save error:', res.error.message || res.error);
                alert('Database notification: ' + (res.error.message || JSON.stringify(res.error)) + '\n\nThe record has been saved locally.');
            }
        } catch (dbErr) {
            console.warn('Database insert exception:', dbErr);
            alert('Database connection unavailable. The record has been saved locally for this session.');
        }
    }

    if (qtyIn > 0 && typeof sbInsert === 'function') {
        try {
            await sbInsert(STOCK_IN_TABLE, {
                stock_id: stockId,
                product_name: productName,
                category: category,
                qty_in: qtyIn,
                qty_out: 0,
                cost: 0,
                status: status,
                product_id: linkedProductId || null
            });
        } catch (e) { }
    }
    if (qtyOut > 0 && typeof sbInsert === 'function') {
        try {
            await sbInsert(STOCK_OUT_TABLE, {
                stock_id: stockId,
                product_name: productName,
                category: category,
                qty_out: qtyOut,
                balance: balance,
                status: status,
                product_id: linkedProductId || null
            });
        } catch (e) { }
    }

    const tbody = document.getElementById('stock-tbody');
    if (tbody) {
        const tr = document.createElement('tr');
        tr.dataset.id = insertedId;
        tr.innerHTML = `
            <td class="cell-muted">${escapeHtml(stockId)}</td>
            <td class="cell-bold">${escapeHtml(productName)}</td>
            <td class="cell-muted">${escapeHtml(category)}</td>
            <td class="cell-qty-in">${qtyIn}</td>
            <td class="cell-qty-out">${qtyOut}</td>
            <td>${balance}</td>
            <td class="cell-muted">-</td>
            <td><span class="badge ${badgeClass}">${status}</span></td>
            <td>${attachHtml}</td>
            <td class="cell-muted">${now}</td>
            <td><button class="dots-btn" title="More" onclick="openStockMenu(this)"><i class="ph ph-dots-three"></i></button></td>
        `;
        tbody.insertBefore(tr, tbody.firstChild);
    }

    logAudit('Added', 'Product Stock', `${getCurrentUser()} created Stock record "${productName}" (ID: ${stockId}) [In: ${qtyIn}, Out: ${qtyOut}, Bal: ${balance}]`, stockId, productName);

    if (window._stockBalanceMap && stockId) {
        window._stockBalanceMap[stockId.toLowerCase()] = balance;
    }
    await recalcProductStockByStockId(stockId);

    saveAllMovementTables();
    updateDashboardStats();
    // Reset full form
    const form = document.getElementById('fullAddRecordForm');
    if (form) form.reset();
    const balEl = document.getElementById('full-balance');
    if (balEl) balEl.value = '0';
    // Auto-fill a fresh Stock ID for the next potential record
    if (typeof window.autoGenerateFullPageStockId === 'function') {
        window.autoGenerateFullPageStockId();
    } else {
        const fullStockId = document.getElementById('full-stock-id');
        if (fullStockId) fullStockId.value = '';
    }
    _fullPageAttachmentBase64 = null;
    _fullPageAttachmentName = '';
    const prev = document.getElementById('attachment-preview');
    if (prev) prev.style.display = 'none';

    document.getElementById('stock-empty')?.classList.add('hidden');
    navigateToPage('product-stock');
}
window.saveFullPageRecord = saveFullPageRecord;

function autoCalculateFullRecordBalance() {
    const qtyIn = Math.max(0, toInteger(document.getElementById('full-qty-in')?.value));
    const qtyOut = Math.max(0, toInteger(document.getElementById('full-qty-out')?.value));
    const balEl = document.getElementById('full-balance');
    if (balEl) balEl.value = Math.max(0, qtyIn - qtyOut);
}
window.autoCalculateFullRecordBalance = autoCalculateFullRecordBalance;

function autoCalculateModalRecordBalance() {
    const qtyIn = Math.max(0, toInteger(document.getElementById('modal-qty-in')?.value));
    const qtyOut = Math.max(0, toInteger(document.getElementById('modal-qty-out')?.value));
    const balEl = document.getElementById('modal-balance');
    if (balEl) balEl.value = Math.max(0, qtyIn - qtyOut);
}
window.autoCalculateModalRecordBalance = autoCalculateModalRecordBalance;

// Lock (grey out) the identity fields while editing an existing stock record —
// Stock ID / Product Name / Category are the record's key and must stay unchanged.
function _setStockRecordModalLocked(locked) {
    ['modal-stock-id', 'modal-product-name', 'modal-company', 'modal-qty-in', 'modal-qty-out'].forEach(fid => {
        const el = document.getElementById(fid);
        if (!el) return;
        el.readOnly = locked;
        el.style.background = locked ? '#f1f5f9' : '';
        el.style.color = locked ? '#64748b' : '';
        el.style.cursor = locked ? 'not-allowed' : '';
    });
}
window._setStockRecordModalLocked = _setStockRecordModalLocked;

function openAddRecordModal() {
    window._editingStockRow = null;
    const modal = document.getElementById('add-record-modal');
    if (modal) {
        const title = modal.querySelector('.modal-header h2');
        if (title) title.textContent = 'Add Stock Record';
        const saveBtn = modal.querySelector('.modal-footer .btn-primary');
        if (saveBtn) saveBtn.textContent = 'Save Record';
        _setStockRecordModalLocked(false);
        document.getElementById('modal-stock-id').value = '';
        document.getElementById('modal-product-name').value = '';
        document.getElementById('modal-company').value = '';
        document.getElementById('modal-qty-in').value = '0';
        document.getElementById('modal-qty-out').value = '0';
        document.getElementById('modal-balance').value = '0';
        const statusEl = document.getElementById('modal-status');
        if (statusEl) statusEl.value = 'In Stock';
        if (typeof window.populateLinkedProductDropdowns === 'function') window.populateLinkedProductDropdowns();
        modal.classList.remove('hidden');
    }
}
window.openAddRecordModal = openAddRecordModal;

function closeAddRecordModal() {
    const modal = document.getElementById('add-record-modal');
    if (modal) modal.classList.add('hidden');
}
window.closeAddRecordModal = closeAddRecordModal;

function closeModalOnOverlay(e) {
    if (e.target === document.getElementById('add-record-modal')) closeAddRecordModal();
}
window.closeModalOnOverlay = closeModalOnOverlay;

async function saveRecord() {
    const stockId = getElementValue('modal-stock-id');
    const productName = getElementValue('modal-product-name');
    const category = getElementValue('modal-company');
    const qtyIn = Math.max(0, toInteger(getElementValue('modal-qty-in')));
    const qtyOut = Math.max(0, toInteger(getElementValue('modal-qty-out')));
    const modalStatus = document.getElementById('modal-status')?.value;

    if (!stockId || !productName || !category) {
        alert('Please fill in Stock ID, Product Name, and Category.');
        return;
    }
    const balance = Math.max(0, qtyIn - qtyOut);
    const status = modalStatus || computeStockStatus(balance, '');
    const badgeClass = status === 'In Stock' ? 'badge-in' : status === 'Low Stock' ? 'badge-low' : 'badge-out';
    const now = new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

    const editingRow = window._editingStockRecordRow;

    if (editingRow) {
        // === UPDATE EXISTING STOCK RECORD ===
        const origStockId = editingRow.cells[0]?.textContent.trim() || stockId;
        const dbId = editingRow.dataset.dbId || editingRow.dataset.id;
        const filter = dbId ? { 'id': `eq.${dbId}` } : { 'stock_id': `eq.${origStockId}` };
        if (typeof sbUpdate === 'function') {
            try {
                await sbUpdate(PRODUCT_STOCK_TABLE, filter, {
                    stock_id: stockId,
                    product_name: productName,
                    category: category,
                    qty_in: qtyIn,
                    qty_out: qtyOut,
                    status: status
                });
            } catch (err) {
                console.warn('Product Stock update error:', err);
            }
        }

        if (editingRow.cells[0]) editingRow.cells[0].textContent = stockId;
        if (editingRow.cells[1]) editingRow.cells[1].textContent = productName;
        if (editingRow.cells[2]) editingRow.cells[2].textContent = category;
        if (editingRow.cells[3]) editingRow.cells[3].textContent = qtyIn;
        if (editingRow.cells[4]) editingRow.cells[4].textContent = qtyOut;
        if (editingRow.cells[5]) editingRow.cells[5].textContent = balance;
        if (editingRow.cells[7]) editingRow.cells[7].innerHTML = typeof getProductStatusBadge === 'function' ? getProductStatusBadge(status) : `<span class="badge ${badgeClass}">${status}</span>`;
        if (editingRow.cells[9]) editingRow.cells[9].textContent = now;

        logAudit('Edited', 'Product Stock', `${getCurrentUser()} updated Stock record "${productName}" (ID: ${stockId}) [In: ${qtyIn}, Out: ${qtyOut}, Bal: ${balance}]`, stockId, productName);
        window._editingStockRecordRow = null;
    } else {
        // === INSERT NEW STOCK RECORD ===
        let insertedId = null;
        if (typeof sbUpsertByStockId === 'function') {
            try {
                const payload = {
                    stock_id: stockId,
                    product_name: productName,
                    category: category,
                    qty_in: qtyIn,
                    qty_out: qtyOut,
                    status: status,
                    attachment_id: null,
                    product_id: null
                };
                const res = await sbUpsertByStockId(PRODUCT_STOCK_TABLE, payload);
                if (res.data) insertedId = res.data.id;
            } catch (err) {
                console.warn('Product Stock upsert error:', err);
            }
        } else if (typeof sbInsert === 'function') {
            try {
                const res = await sbInsert(PRODUCT_STOCK_TABLE, {
                    stock_id: stockId,
                    product_name: productName,
                    category: category,
                    qty_in: qtyIn,
                    qty_out: qtyOut,
                    status: status,
                    attachment_id: null,
                    product_id: null
                });
                if (res.data) insertedId = res.data.id;
            } catch (err) {
                console.warn('Product Stock insert error:', err);
            }
        }

        if (qtyIn > 0 && typeof sbInsert === 'function') {
            try {
                await sbInsert(STOCK_IN_TABLE, {
                    stock_id: stockId,
                    product_name: productName,
                    category: category,
                    qty_in: qtyIn,
                    qty_out: 0,
                    cost: 0,
                    status: status
                });
            } catch (e) { }
        }
        if (qtyOut > 0 && typeof sbInsert === 'function') {
            try {
                await sbInsert(STOCK_OUT_TABLE, {
                    stock_id: stockId,
                    product_name: productName,
                    category: category,
                    qty_out: qtyOut,
                    balance: balance,
                    status: status
                });
            } catch (e) { }
        }

        const tbody = document.getElementById('stock-tbody');
        if (tbody) {
            const tr = document.createElement('tr');
            if (insertedId) tr.dataset.id = insertedId;
            tr.innerHTML = `
                <td class="cell-muted">${escapeHtml(stockId)}</td>
                <td class="cell-bold">${escapeHtml(productName)}</td>
                <td class="cell-muted">${escapeHtml(category)}</td>
                <td class="cell-qty-in">${qtyIn}</td>
                <td class="cell-qty-out">${qtyOut}</td>
                <td>${balance}</td>
                <td class="cell-muted">-</td>
                <td>${typeof getProductStatusBadge === 'function' ? getProductStatusBadge(status) : `<span class="badge ${badgeClass}">${status}</span>`}</td>
                <td><span class="cell-muted"></span></td>
                <td class="cell-muted">${now}</td>
                <td><button class="dots-btn" title="More" onclick="openStockMenu(this)"><i class="ph ph-dots-three"></i></button></td>
            `;
            tbody.insertBefore(tr, tbody.firstChild);
        }
    }

    if (window._stockBalanceMap && stockId) {
        window._stockBalanceMap[stockId.toLowerCase()] = balance;
    }
    await recalcProductStockByStockId(stockId);

    saveAllMovementTables();
    updateDashboardStats();
    closeAddRecordModal();
    document.getElementById('stock-empty')?.classList.add('hidden');
}
window.saveRecord = saveRecord;



// ======== 3. DASHBOARD CHARTS ENGINE ========

let _dashMovementChart = null;
let _dashCategoryChart = null;
let _chartInitRetries = 0;

async function initDashboardCharts() {
    if (typeof Chart === 'undefined') {
        if (_chartInitRetries++ < 20) {
            setTimeout(initDashboardCharts, 150);
        } else {
            console.warn('Chart.js not loaded after max retries  charts skipped.');
        }
        return;
    }
    _chartInitRetries = 0;

    const moveCtx = document.getElementById('dashMovementChart');
    const catCtx = document.getElementById('dashCategoryChart');
    if (!moveCtx || !catCtx) return;

    // Calculate current live numbers for the chart
    const inVal = parseInt((document.getElementById('dash-stock-in')?.textContent || '150').replace(/,/g, '')) || 150;
    const outVal = parseInt((document.getElementById('dash-stock-out')?.textContent || '75').replace(/,/g, '')) || 75;
    const maxVal = Math.max(inVal, outVal, 100);

    // 1. Stock Movement Chart (shows product name by default, with monthly toggle)
    renderDashboardMovementChart();

    // 2. Value by Category Donut Chart (dynamic)
    const catData = await buildCategoryDonut();
    if (_dashCategoryChart) {
        _dashCategoryChart.destroy();
        _dashCategoryChart = null;
    }
    _dashCategoryChart = new Chart(catCtx, {
        type: 'doughnut',
        data: catData,
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '70%',
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        boxWidth: 10,
                        font: { size: 11, family: 'Inter' }
                    }
                }
            }
        }
    });
}
window.initDashboardCharts = initDashboardCharts;


function renderDashboardMovementChart() {
    if (typeof Chart === 'undefined') return;
    const moveCtx = document.getElementById('dashMovementChart');
    if (!moveCtx) return;

    const filterEl = document.getElementById('dash-movement-filter');
    const viewMode = filterEl ? filterEl.value : 'by-product';

    const titleEl = document.getElementById('dash-movement-title');
    if (titleEl) {
        titleEl.textContent = viewMode === 'by-product' ? 'Stock Movement by Product' : 'Stock Movement (Last 6 Months)';
    }


    const isSimilar = typeof window.isSimilarProductName === 'function'
        ? window.isSimilarProductName
        : (typeof isSimilarProductName === 'function'
            ? isSimilarProductName
            : (a, b) => a.toLowerCase().trim() === b.toLowerCase().trim());


    let stockRows = Array.from(document.querySelectorAll('#stock-tbody tr')).filter(r => {
        const name = r.cells[1]?.textContent.trim();
        return name && name !== '' && name !== '-';
    });

    if (stockRows.length === 0) {
        try {
            const cached = localStorage.getItem('inventory_stock_table_v3');
            if (cached) {
                const temp = document.createElement('tbody');
                temp.innerHTML = cached;
                stockRows = Array.from(temp.querySelectorAll('tr')).filter(r => {
                    const name = r.cells[1]?.textContent.trim();
                    return name && name !== '' && name !== '-';
                });
            }
        } catch (e) { }
    }


    const productMap = [];

    stockRows.forEach(r => {
        const rawName = r.cells[1]?.textContent.trim() || 'Product';
        const qtyIn = parseInt(r.cells[3]?.textContent.replace(/,/g, '').trim(), 10) || 0;
        const qtyOut = parseInt(r.cells[4]?.textContent.replace(/,/g, '').trim(), 10) || 0;

        let entry = productMap.find(item => isSimilar(item.name, rawName));
        if (!entry) {
            entry = { name: rawName, qtyIn: 0, qtyOut: 0 };
            productMap.push(entry);
        } else {

            if ((rawName.length > entry.name.length && /^[A-Z]/.test(rawName)) ||
                (!/^[A-Z]/.test(entry.name) && /^[A-Z]/.test(rawName))) {
                entry.name = rawName;
            }
        }
        entry.qtyIn += qtyIn;
        entry.qtyOut += qtyOut;
    });

    // If no products found in stockRows, check stock-in and stock-out tables
    if (productMap.length === 0) {
        const stockInRows = Array.from(document.querySelectorAll('#stock-in-tbody tr')).filter(r => {
            const name = r.cells[1]?.textContent.trim();
            return name && name !== '' && name !== '-';
        });
        const stockOutRows = Array.from(document.querySelectorAll('#stock-out-tbody tr')).filter(r => {
            const name = r.cells[1]?.textContent.trim();
            return name && name !== '' && name !== '-';
        });

        stockInRows.forEach(r => {
            const rawName = r.cells[1]?.textContent.trim() || 'Product';
            const qty = parseInt(r.cells[3]?.textContent.replace(/,/g, '').trim(), 10) || 0;
            let entry = productMap.find(item => isSimilar(item.name, rawName));
            if (!entry) {
                entry = { name: rawName, qtyIn: 0, qtyOut: 0 };
                productMap.push(entry);
            }
            entry.qtyIn += qty;
        });

        stockOutRows.forEach(r => {
            const rawName = r.cells[1]?.textContent.trim() || 'Product';
            const qty = parseInt(r.cells[3]?.textContent.replace(/,/g, '').trim(), 10) || 0;
            let entry = productMap.find(item => isSimilar(item.name, rawName));
            if (!entry) {
                entry = { name: rawName, qtyIn: 0, qtyOut: 0 };
                productMap.push(entry);
            }
            entry.qtyOut += qty;
        });
    }

    // Fallback if still empty: read numbers from summary cards
    if (productMap.length === 0) {
        const inVal = parseInt((document.getElementById('dash-stock-in')?.textContent || '0').replace(/,/g, '')) || 0;
        const outVal = parseInt((document.getElementById('dash-stock-out')?.textContent || '0').replace(/,/g, '')) || 0;
        if (inVal > 0 || outVal > 0) {
            productMap.push({ name: 'Biometric kiosk', qtyIn: inVal, qtyOut: outVal });
        }
    }

    let chartLabels = [];
    let inSeries = [];
    let outSeries = [];
    let tooltipCallbacks = {};

    if (viewMode === 'by-product') {
        // Sort products by total movement volume descending
        productMap.sort((a, b) => (b.qtyIn + b.qtyOut) - (a.qtyIn + a.qtyOut));
        const displayProducts = productMap.slice(0, 10);

        chartLabels = displayProducts.map(p => p.name);
        inSeries = displayProducts.map(p => p.qtyIn);
        outSeries = displayProducts.map(p => p.qtyOut);

        tooltipCallbacks = {
            title: function (tooltipItems) {
                return tooltipItems[0]?.label || '';
            },
            label: function (context) {
                const label = context.dataset.label || '';
                const val = context.parsed.y || 0;
                return ` ${label}: ${val.toLocaleString()} units`;
            }
        };
    } else {

        const nowDt = new Date();
        const monthLabels = [];
        for (let i = 5; i >= 0; i--) {
            const d = new Date(nowDt.getFullYear(), nowDt.getMonth() - i, 1);
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, '0');
            monthLabels.push(`${y}-${m}`);
        }
        chartLabels = monthLabels;

        const totalIn = productMap.reduce((s, p) => s + p.qtyIn, 0);
        const totalOut = productMap.reduce((s, p) => s + p.qtyOut, 0);

        inSeries = monthLabels.map((lbl, idx) => (idx === monthLabels.length - 1 ? totalIn : 0));
        outSeries = monthLabels.map((lbl, idx) => (idx === monthLabels.length - 1 ? totalOut : 0));

        tooltipCallbacks = {
            title: function (tooltipItems) {
                return `${tooltipItems[0]?.label || ''}`;
            },
            label: function (context) {
                const label = context.dataset.label || '';
                const val = context.parsed.y || 0;
                return ` ${label}: ${val.toLocaleString()} units`;
            },
            afterBody: function () {
                if (productMap.length > 0) {
                    return ['', 'Products:', ...productMap.map(p => ` â€¢ ${p.name} (In: ${p.qtyIn}, Out: ${p.qtyOut})`)];
                }
                return [];
            }
        };
    }

    const allVals = [...inSeries, ...outSeries];
    const maxVal = Math.max(...allVals, 50);

    if (_dashMovementChart) {
        _dashMovementChart.destroy();
        _dashMovementChart = null;
    }

    _dashMovementChart = new Chart(moveCtx, {
        type: 'bar',
        data: {
            labels: chartLabels,
            datasets: [
                {
                    label: 'Stock In',
                    data: inSeries,
                    backgroundColor: '#14162e',
                    borderRadius: 4,
                    barPercentage: chartLabels.length > 4 ? 0.7 : 0.45,
                    categoryPercentage: chartLabels.length > 4 ? 0.7 : 0.5
                },
                {
                    label: 'Stock Out',
                    data: outSeries,
                    backgroundColor: '#2563eb',
                    borderRadius: 4,
                    barPercentage: chartLabels.length > 4 ? 0.7 : 0.45,
                    categoryPercentage: chartLabels.length > 4 ? 0.7 : 0.5
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: tooltipCallbacks,
                    padding: 10,
                    boxPadding: 4,
                    titleFont: { weight: '600', size: 13 },
                    bodyFont: { size: 12 }
                }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: {
                        color: '#475569',
                        font: { weight: '600', size: 12 },
                        maxRotation: 20,
                        minRotation: 0,
                        callback: function (val, index) {
                            const label = this.getLabelForValue(val);
                            if (typeof label === 'string' && label.length > 24) {
                                return label.substring(0, 22) + '...';
                            }
                            return label;
                        }
                    }
                },
                y: {
                    min: 0,
                    max: Math.ceil((maxVal * 1.2) / 20) * 20,
                    ticks: {
                        stepSize: Math.max(20, Math.ceil((maxVal * 1.2) / 80) * 20),
                        color: '#64748b'
                    },
                    grid: { color: '#f1f5f9' }
                }
            }
        }
    });
}
window.renderDashboardMovementChart = renderDashboardMovementChart;

// Value by Category Donut Chart (dynamic, aggregates product_stock)
async function buildCategoryDonut() {
    if (typeof sbSelectAll !== 'function') {
        return {
            labels: ['Electronics', 'Furniture', 'Office Supplies', 'General'],
            datasets: [{ data: [58, 31, 11, 0], backgroundColor: ['#14162e', '#2563eb', '#10b981', '#f97316'] }]
        };
    }
    const { data: ps } = await sbSelectAll(PRODUCT_STOCK_TABLE);
    const agg = {};
    ps?.forEach(p => {
        const name = (p.category || p.product_name || 'General').trim() || 'General';
        const currentBalance = Math.max(0, (Number(p.qty_in) || 0) - (Number(p.qty_out) || 0));
        agg[name] = (agg[name] || 0) + Math.max(0, currentBalance);
    });
    const labels = Object.keys(agg);
    const data = Object.values(agg);
    if (labels.length === 0) {
        return {
            labels: ['Electronics', 'Furniture', 'Office Supplies', 'General'],
            datasets: [{
                data: [58, 31, 11, 0],
                backgroundColor: ['#14162e', '#2563eb', '#10b981', '#f97316']
            }]
        };
    }
    return {
        labels,
        datasets: [{
            data,
            backgroundColor: [
                '#14162e', '#2563eb', '#10b981', '#f97316',
                '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6'
            ].slice(0, labels.length)
        }]
    };
}

// ======== 3. REPORTS PAGE ENGINE & DYNAMIC CHARTS ========

let _barChart = null;
let _donutChart = null;
let _statusChart = null;
let _currentReportTab = 'current-stock';

const REPORT_CATEGORY_COLORS = [
    '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
    '#ec4899', '#06b6d4', '#14b8a6', '#f97316', '#6366f1'
];

function getDynamicReportData(tabKey = 'current-stock') {
    const parseRowData = (tr, sidIdx, nameIdx, catIdx, qtyIdx, priceIdx) => {
        const sid = tr.cells[sidIdx]?.textContent.trim() || '';
        let name = tr.cells[nameIdx]?.textContent.trim() || '';
        let cat = tr.cells[catIdx]?.textContent.trim() || 'General';
        const qtyText = tr.cells[qtyIdx]?.textContent.replace(/,/g, '').trim() || '0';
        const qty = parseInt(qtyText, 10) || 0;
        const priceText = priceIdx !== undefined ? (tr.cells[priceIdx]?.textContent.replace(/BND|,/g, '').trim() || '0') : '0';
        const price = parseFloat(priceText) || 0;

        if (!name || name === '-') {
            name = sid || 'Unnamed Product';
        }
        if (!cat || cat === '-') {
            cat = 'General';
        }
        return { sid, name, cat, qty, price };
    };

    const isValidDataRow = (tr) => {
        return tr && tr.cells && tr.cells.length >= 4 && !tr.querySelector('td[colspan]');
    };

    if (tabKey === 'current-stock') {
        const items = [];
        const catMap = {};
        let totalItems = 0;

        // Build price map from cached Stock In if available
        const priceMap = {};
        if (Array.isArray(window._cachedStockIn)) {
            window._cachedStockIn.forEach(si => {
                const sid = String(si.stock_id || '').toLowerCase();
                const cost = parseFloat(si.cost) || 0;
                // Only update if cost is positive (avoid overwriting good value with 0)
                if (sid && cost > 0) priceMap[sid] = cost;
            });
        }

        if (Array.isArray(window._cachedProductStock) && window._cachedProductStock.length > 0) {
            window._cachedProductStock.forEach(item => {
                const bal = Math.max(0, (parseInt(item.qty_in) || 0) - (parseInt(item.qty_out) || 0));
                const sid = String(item.stock_id || '');
                const name = (item.product_name || sid || 'Unnamed Product').trim();
                const cat = (item.category || 'General').trim();
                const unitPrice = priceMap[sid.toLowerCase()] || 0;
                const totalVal = unitPrice * bal;
                items.push({
                    name: name,
                    sku: sid,
                    category: cat,
                    qty: bal,
                    unitPrice: unitPrice,
                    totalVal: totalVal
                });
                catMap[cat] = (catMap[cat] || 0) + bal;
                totalItems += bal;
            });
        } else {
            const stockRows = Array.from(document.querySelectorAll('#stock-tbody tr')).filter(isValidDataRow);
            if (stockRows.length > 0) {
                stockRows.forEach(tr => {
                    // cells: 0=StockID, 1=Name, 2=Category, 3=QtyIn, 4=QtyOut, 5=Balance, 6=TotalPrice, 7=Status
                    const row = parseRowData(tr, 0, 1, 2, 3);
                    const qtyIn = parseInt(tr.cells[3]?.textContent.replace(/,/g, '').trim() || '0', 10) || 0;
                    const qtyOut = parseInt(tr.cells[4]?.textContent.replace(/,/g, '').trim() || '0', 10) || 0;
                    const bal = Math.max(0, qtyIn - qtyOut);
                    const costCell = tr.cells[6];
                    // cell[6] is Total Price = unitPrice * balance, so derive unitPrice back
                    const totalVal = parseFloat(costCell?.textContent.replace(/[^0-9.]/g, '')) || 0;
                    const unitPrice = bal > 0 && totalVal > 0 ? Math.round(totalVal / bal) : 0;
                    items.push({
                        name: row.name,
                        sku: row.sid,
                        category: row.cat,
                        qty: bal,
                        unitPrice: unitPrice,
                        totalVal: totalVal
                    });
                    catMap[row.cat] = (catMap[row.cat] || 0) + bal;
                    totalItems += bal;
                });
            } else if (Array.isArray(window._allMasterProducts) && window._allMasterProducts.length > 0) {
                window._allMasterProducts.forEach(p => {
                    const tag = (p.client_tag_number || p.serial_number || '').trim();
                    const name = (p.item_name || tag || 'Item').trim();
                    const cat = (p.category || 'General').trim();
                    const bal = (window._stockBalanceMap && tag && window._stockBalanceMap[tag.toLowerCase()] !== undefined)
                        ? window._stockBalanceMap[tag.toLowerCase()]
                        : (p.status === 'In Stock' ? 1 : 0);

                    items.push({
                        name: name,
                        sku: tag,
                        category: cat,
                        qty: bal,
                        unitPrice: 0,
                        totalVal: 0
                    });
                    catMap[cat] = (catMap[cat] || 0) + bal;
                    totalItems += bal;
                });
            }
        }

        items.sort((a, b) => b.qty - a.qty);
        const topItems = items.slice(0, 8);

        const catKeys = Object.keys(catMap);
        const totalCatQty = Object.values(catMap).reduce((a, b) => a + b, 0) || 1;
        const donutLabels = catKeys.length
            ? catKeys.map(c => `${c} (${Math.round((catMap[c] / totalCatQty) * 100)}%)`)
            : ['No Stock (0%)'];
        const donutData = catKeys.length ? catKeys.map(c => catMap[c]) : [1];

        return {
            barTitle: 'Top Products by Current Stock Quantity',
            barLabels: topItems.length ? topItems.map(i => [i.name, i.sku]) : ['No Products'],
            barData: topItems.length ? topItems.map(i => i.qty) : [0],
            barUnit: '',
            donutLabels: donutLabels,
            donutData: donutData,
            donutColors: REPORT_CATEGORY_COLORS.slice(0, Math.max(1, catKeys.length)),
            items: items,
            summaryText: `Total Current Stock: ${totalItems.toLocaleString()} items across ${items.length} product(s)`
        };
    } else if (tabKey === 'stock-in') {
        const productAggMap = {};
        const catMap = {};
        let totalIn = 0;

        const fromDate = document.getElementById('report-from-date')?.value || '';
        const toDate = document.getElementById('report-to-date')?.value || '';

        if (Array.isArray(window._cachedStockIn) && window._cachedStockIn.length > 0) {
            window._cachedStockIn.forEach(row => {
                if (fromDate || toDate) {
                    const dateStr = row.created_at || row.followup_date || '';
                    if (dateStr) {
                        const d = parseDateToYMD(dateStr);
                        if (d && fromDate && d < fromDate) return;
                        if (d && toDate && d > toDate) return;
                    }
                }

                const qty = Math.max(0, parseInt(row.qty_in, 10) || 0);
                if (qty <= 0) return;

                const sid = String(row.stock_id || 'â€”');
                const name = (row.product_name || sid || 'Unnamed Product').trim();
                const cat = (row.category || 'General').trim();
                const price = parseFloat(row.cost) || 0;

                const key = `${name}__${sid}`;
                if (!productAggMap[key]) {
                    productAggMap[key] = { name: name, sku: sid, category: cat, qty: 0, unitPrice: price };
                }
                productAggMap[key].qty += qty;
                catMap[cat] = (catMap[cat] || 0) + qty;
                totalIn += qty;
            });
        } else {
            const siRows = Array.from(document.querySelectorAll('#stock-in-tbody tr')).filter(isValidDataRow);
            const sourceRows = siRows.length > 0 ? siRows : Array.from(document.querySelectorAll('#stock-tbody tr')).filter(isValidDataRow);

            sourceRows.forEach(tr => {
                if (fromDate || toDate) {
                    const dateStr = tr.dataset.createdAt || tr.dataset.followupDate || '';
                    if (dateStr) {
                        const d = parseDateToYMD(dateStr);
                        if (d && fromDate && d < fromDate) return;
                        if (d && toDate && d > toDate) return;
                    }
                }

                const qtyCol = siRows.length > 0 ? 3 : 3;
                const row = parseRowData(tr, 0, 1, 2, qtyCol, siRows.length > 0 ? 5 : undefined);
                if (row.qty <= 0) return;

                const key = `${row.name}__${row.sid}`;
                if (!productAggMap[key]) {
                    productAggMap[key] = { name: row.name, sku: row.sid, category: row.cat, qty: 0, unitPrice: row.price };
                }
                productAggMap[key].qty += row.qty;
                catMap[row.cat] = (catMap[row.cat] || 0) + row.qty;
                totalIn += row.qty;
            });
        }

        const items = Object.values(productAggMap).sort((a, b) => b.qty - a.qty);
        const topItems = items.slice(0, 8);

        const catKeys = Object.keys(catMap);
        const totalCatQty = Object.values(catMap).reduce((a, b) => a + b, 0) || 1;
        const donutLabels = catKeys.length
            ? catKeys.map(c => `${c} (${Math.round((catMap[c] / totalCatQty) * 100)}%)`)
            : ['No Stock In (0%)'];
        const donutData = catKeys.length ? catKeys.map(c => catMap[c]) : [1];

        return {
            barTitle: 'Top Products by Stock In Quantity',
            barLabels: topItems.length ? topItems.map(i => [i.name, i.sku]) : ['No Stock In Recorded'],
            barData: topItems.length ? topItems.map(i => i.qty) : [0],
            barUnit: '',
            donutLabels: donutLabels,
            donutData: donutData,
            donutColors: REPORT_CATEGORY_COLORS.slice(0, Math.max(1, catKeys.length)),
            items: items,
            summaryText: `Total Stock In: ${totalIn.toLocaleString()} items received`
        };
    } else if (tabKey === 'stock-out') {
        const productAggMap = {};
        const catMap = {};
        let totalOut = 0;

        const fromDate = document.getElementById('report-from-date')?.value || '';
        const toDate = document.getElementById('report-to-date')?.value || '';

        if (Array.isArray(window._cachedStockOut) && window._cachedStockOut.length > 0) {
            window._cachedStockOut.forEach(row => {
                if (fromDate || toDate) {
                    const dateStr = row.created_at || row.followup_date || '';
                    if (dateStr) {
                        const d = parseDateToYMD(dateStr);
                        if (d && fromDate && d < fromDate) return;
                        if (d && toDate && d > toDate) return;
                    }
                }

                const qty = Math.max(0, parseInt(row.qty_out, 10) || 0);
                if (qty <= 0) return;

                const sid = String(row.stock_id || 'â€”');
                const name = (row.product_name || sid || 'Unnamed Product').trim();
                const cat = (row.category || 'General').trim();

                const key = `${name}__${sid}`;
                if (!productAggMap[key]) {
                    productAggMap[key] = { name: name, sku: sid, category: cat, qty: 0 };
                }
                productAggMap[key].qty += qty;
                catMap[cat] = (catMap[cat] || 0) + qty;
                totalOut += qty;
            });
        } else {
            const soRows = Array.from(document.querySelectorAll('#stock-out-tbody tr')).filter(isValidDataRow);
            const sourceRows = soRows.length > 0 ? soRows : Array.from(document.querySelectorAll('#stock-tbody tr')).filter(isValidDataRow);

            sourceRows.forEach(tr => {
                if (fromDate || toDate) {
                    const dateStr = tr.dataset.createdAt || tr.cells[6]?.textContent.trim() || '';
                    if (dateStr) {
                        const d = parseDateToYMD(dateStr);
                        if (d && fromDate && d < fromDate) return;
                        if (d && toDate && d > toDate) return;
                    }
                }

                const qtyCol = soRows.length > 0 ? 3 : 4;
                const row = parseRowData(tr, 0, 1, 2, qtyCol);
                if (row.qty <= 0) return;

                const key = `${row.name}__${row.sid}`;
                if (!productAggMap[key]) {
                    productAggMap[key] = { name: row.name, sku: row.sid, category: row.cat, qty: 0 };
                }
                productAggMap[key].qty += row.qty;
                catMap[row.cat] = (catMap[row.cat] || 0) + row.qty;
                totalOut += row.qty;
            });
        }

        const items = Object.values(productAggMap).sort((a, b) => b.qty - a.qty);
        const topItems = items.slice(0, 8);

        const catKeys = Object.keys(catMap);
        const totalCatQty = Object.values(catMap).reduce((a, b) => a + b, 0) || 1;
        const donutLabels = catKeys.length
            ? catKeys.map(c => `${c} (${Math.round((catMap[c] / totalCatQty) * 100)}%)`)
            : ['No Stock Out (0%)'];
        const donutData = catKeys.length ? catKeys.map(c => catMap[c]) : [1];

        return {
            barTitle: 'Top Products by Stock Out Quantity',
            barLabels: topItems.length ? topItems.map(i => [i.name, i.sku]) : ['No Stock Out Recorded'],
            barData: topItems.length ? topItems.map(i => i.qty) : [0],
            barUnit: '',
            donutLabels: donutLabels,
            donutData: donutData,
            donutColors: REPORT_CATEGORY_COLORS.slice(0, Math.max(1, catKeys.length)),
            items: items,
            summaryText: `Total Stock Out: ${totalOut.toLocaleString()} items dispatched`
        };
    }
    return { barTitle: 'Report', barLabels: [], barData: [], barUnit: '', donutLabels: [], donutData: [], donutColors: [], items: [], summaryText: '' };
}
window.getDynamicReportData = getDynamicReportData;

function renderReportTables(tabKey = 'current-stock', reportData) {
    if (!reportData) return;

    if (tabKey === 'current-stock') {
        const tbody = document.getElementById('tbody-report-current');
        const summary = document.getElementById('report-summary-text');
        if (summary) summary.textContent = reportData.summaryText || 'Total Stock: 0 items';
        if (tbody) {
            tbody.innerHTML = '';
            if (!reportData.items || reportData.items.length === 0) {
                tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:24px;color:#94a3b8;"><i class="ph ph-tray" style="margin-right:6px;"></i>No current stock records found.</td></tr>';
            } else {
                reportData.items.forEach(item => {
                    const tr = document.createElement('tr');
                    const unitPriceDisplay = item.unitPrice ? `BND ${item.unitPrice.toLocaleString()}` : '-';
                    const totalValDisplay = item.totalVal ? `BND ${item.totalVal.toLocaleString()}` : '-';
                    tr.innerHTML = `
                            <td class="cell-bold">${escapeHtml(item.name)}</td>
                            <td class="cell-muted">${escapeHtml(item.sku || '')}</td>
                            <td class="cell-muted">${escapeHtml(item.category || 'General')}</td>
                            <td class="cell-bold">${item.qty.toLocaleString()}</td>
                            <td class="cell-muted">${unitPriceDisplay}</td>
                            <td class="cell-bold">${totalValDisplay}</td>
                        `;
                    tbody.appendChild(tr);
                });
            }
        }
    } else if (tabKey === 'stock-in') {
        const tbody = document.getElementById('tbody-report-stock-in');
        if (tbody) {
            tbody.innerHTML = '';
            if (!reportData.items || reportData.items.length === 0) {
                tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:24px;color:#94a3b8;"><i class="ph ph-tray" style="margin-right:6px;"></i>No stock in records found.</td></tr>';
            } else {
                reportData.items.forEach(item => {
                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                            <td class="cell-bold">${escapeHtml(item.name)}</td>
                            <td class="cell-muted">${escapeHtml(item.sku || 'â€”')}</td>
                            <td class="cell-muted">${escapeHtml(item.category || 'General')}</td>
                            <td class="cell-qty-in" style="font-weight:600;">+${item.qty.toLocaleString()}</td>
                        `;
                    tbody.appendChild(tr);
                });
            }
        }
    } else if (tabKey === 'stock-out') {
        const tbody = document.getElementById('tbody-report-stock-out');
        if (tbody) {
            tbody.innerHTML = '';
            if (!reportData.items || reportData.items.length === 0) {
                tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:24px;color:#94a3b8;"><i class="ph ph-tray" style="margin-right:6px;"></i>No stock out records found.</td></tr>';
            } else {
                reportData.items.forEach(item => {
                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                            <td class="cell-bold">${escapeHtml(item.name)}</td>
                            <td class="cell-muted">${escapeHtml(item.sku || 'â€”')}</td>
                            <td class="cell-muted">${escapeHtml(item.category || 'General')}</td>
                            <td class="cell-qty-out" style="font-weight:600;">-${item.qty.toLocaleString()}</td>
                        `;
                    tbody.appendChild(tr);
                });
            }
        }
    }
}
window.renderReportTables = renderReportTables;

let _reportInitRetries = 0;
function initReports() {
    if (typeof Chart === 'undefined') {
        if (_reportInitRetries++ < 20) {
            setTimeout(initReports, 150);
        }
        return;
    }
    _reportInitRetries = 0;

    const barCtx = document.getElementById('reportBarChart');
    const donutCtx = document.getElementById('reportDonutChart');
    const statusCtx = document.getElementById('reportStatusChart');
    if (!barCtx || !donutCtx) return;

    const currentTab = _currentReportTab || 'current-stock';
    const data = getDynamicReportData(currentTab);
    renderReportTables(currentTab, data);

    const titleEl = document.getElementById('report-bar-title');
    if (titleEl) titleEl.textContent = data.barTitle;

    // 1. Horizontal Bar Chart
    if (_barChart) {
        try { _barChart.destroy(); } catch (e) { }
        _barChart = null;
    }
    _barChart = new Chart(barCtx, {
        type: 'bar',
        data: {
            labels: data.barLabels.map(label => formatChartLabel(label)),
            datasets: [{
                data: data.barData,
                backgroundColor: '#1e293b',
                borderRadius: 4,
                barThickness: 24
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: function (ctx) {
                            return (data.barUnit || '') + (ctx.raw || 0).toLocaleString();
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: { color: '#e5e7eb' },
                    ticks: {
                        callback: function (val) {
                            return (data.barUnit || '') + val.toLocaleString();
                        }
                    }
                },
                y: {
                    grid: { display: false }
                }
            }
        }
    });

    // 2. Donut Chart
    if (_donutChart) {
        try { _donutChart.destroy(); } catch (e) { }
        _donutChart = null;
    }
    _donutChart = new Chart(donutCtx, {
        type: 'doughnut',
        data: {
            labels: data.donutLabels,
            datasets: [{
                data: data.donutData,
                backgroundColor: data.donutColors,
                borderWidth: 2,
                borderColor: '#ffffff'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '68%',
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        boxWidth: 10,
                        font: { size: 11, family: 'Inter' }
                    }
                }
            }
        }
    });
    // 3. Stock Status Distribution Pie Chart
    renderStatusDistributionChart();
}
window.initReports = initReports;

/**
 * Builds and/or updates the Stock Status Distribution pie chart.
 * Reads status from #stock-tbody rows (column 7 = Status badge).
 */
function renderStatusDistributionChart() {
    const ctx = document.getElementById('reportStatusChart');
    if (!ctx || typeof Chart === 'undefined') return;

    let healthy = 0, low = 0, critical = 0, repair = 0, issued = 0, disposed = 0;
    const stockRows = Array.from(document.querySelectorAll('#stock-tbody tr')).filter(tr =>
        tr.cells && tr.cells.length >= 4 && !tr.querySelector('td[colspan]')
    );

    if (stockRows.length > 0) {
        stockRows.forEach(tr => {
            const bal = parseInt((tr.cells[5]?.textContent || '0').replace(/,/g, '').trim(), 10) || 0;
            const statusText = (tr.cells[7]?.textContent || '').toLowerCase();

            const qtyIn = parseInt((tr.cells[3]?.textContent || '0').replace(/,/g, '').trim(), 10) || 0;

            if (statusText.includes('repair')) repair++;
            else if (statusText.includes('issued')) issued++;
            else if (statusText.includes('disposed')) disposed++;
            else if (bal <= 0 || statusText.includes('out') || statusText === 'critical') critical++;
            else if (statusText.includes('low') || (qtyIn > 0 ? (bal / qtyIn) * 100 < 15 : bal <= 15)) low++;
            else healthy++;
        });
    } else if (Array.isArray(window._allMasterProducts)) {
        window._allMasterProducts.forEach(p => {
            const s = (p.status || '').toLowerCase();
            if (s.includes('repair')) repair++;
            else if (s.includes('issued')) issued++;
            else if (s.includes('disposed')) disposed++;
            else if (s.includes('out') || s === 'critical') critical++;
            else if (s.includes('low')) low++;
            else healthy++;
        });
    }

    const total = healthy + low + critical + repair + issued + disposed || 1;
    const pct = n => Math.round((n / total) * 100);

    const labels = [];
    const chartData = [];
    const colors = [];

    const addStat = (count, name, color) => {
        // Always show Healthy, Low, and Critical even if 0, but only show others if > 0
        if (count > 0 || name === 'Healthy' || name === 'Low' || name === 'Critical') {
            labels.push(`${name} ${pct(count)}%`);
            chartData.push(count);
            colors.push(color);
        }
    };

    addStat(healthy, 'Healthy', '#10b981');
    addStat(low, 'Low', '#f59e0b');
    addStat(critical, 'Critical', '#ef4444');
    addStat(repair, 'Repair', '#b91c1c');
    addStat(issued, 'Issued', '#b45309');
    addStat(disposed, 'Disposed', '#64748b');

    if (_statusChart) {
        _statusChart.data.labels = labels;
        _statusChart.data.datasets[0].backgroundColor = colors;
        _statusChart.data.datasets[0].data = chartData;
        _statusChart.update();
        return;
    }

    _statusChart = new Chart(ctx, {
        type: 'pie',
        data: {
            labels: labels,
            datasets: [{
                data: chartData,
                backgroundColor: colors,
                borderWidth: 2,
                borderColor: '#ffffff',
                hoverOffset: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'right',
                    labels: {
                        boxWidth: 12,
                        padding: 14,
                        font: { size: 12, family: 'Inter' },
                        color: '#374151'
                    }
                },
                tooltip: {
                    callbacks: {
                        label: function (ctx) {
                            const val = ctx.raw || 0;
                            const t = ctx.chart.data.datasets[0].data.reduce((a, b) => a + b, 0) || 1;
                            return ` ${val} item${val !== 1 ? 's' : ''} (${Math.round((val / t) * 100)}%)`;
                        }
                    }
                }
            }
        }
    });
}
window.renderStatusDistributionChart = renderStatusDistributionChart;

function switchReportTab(tabKey) {
    _currentReportTab = tabKey || 'current-stock';

    // Update Tab Button States
    document.querySelectorAll('.report-tab').forEach(btn => btn.classList.remove('active'));
    const activeBtn = document.getElementById('tab-' + _currentReportTab);
    if (activeBtn) activeBtn.classList.add('active');

    // Date Filters visibility
    const dateFilters = document.getElementById('report-date-filters');
    if (dateFilters) {
        if (_currentReportTab === 'current-stock') {
            dateFilters.classList.add('hidden');
        } else {
            dateFilters.classList.remove('hidden');
        }
    }

    // Switch Table Views
    document.querySelectorAll('.report-view-table').forEach(tbl => tbl.classList.add('hidden'));
    const activeTbl = document.getElementById('report-view-' + _currentReportTab);
    if (activeTbl) activeTbl.classList.remove('hidden');

    // Update Charts & Tables
    const data = getDynamicReportData(_currentReportTab);
    renderReportTables(_currentReportTab, data);

    const titleEl = document.getElementById('report-bar-title');
    if (titleEl) titleEl.textContent = data.barTitle;

    if (!_barChart || !_donutChart) {
        initReports();
    } else {
        _barChart.data.labels = data.barLabels.map(label => formatChartLabel(label));
        _barChart.data.datasets[0].data = data.barData;
        _barChart.options.plugins.tooltip.callbacks.label = function (ctx) {
            return (data.barUnit || '') + (ctx.raw || 0).toLocaleString();
        };
        _barChart.options.scales.x.ticks.callback = function (val) {
            return (data.barUnit || '') + val.toLocaleString();
        };
        try { _barChart.resize(); } catch (e) { }
        _barChart.update();

        _donutChart.data.labels = data.donutLabels;
        _donutChart.data.datasets[0].data = data.donutData;
        _donutChart.data.datasets[0].backgroundColor = data.donutColors;
        try { _donutChart.resize(); } catch (e) { }
        _donutChart.update();
    }
    renderStatusDistributionChart();
}
window.switchReportTab = switchReportTab;

function updateReportData() {
    if (_currentReportTab) {
        switchReportTab(_currentReportTab);
    }
}
window.updateReportData = updateReportData;

function resizeReportCharts() {
    try { if (_barChart) _barChart.resize(); } catch (e) { }
    try { if (_donutChart) _donutChart.resize(); } catch (e) { }
    try { if (_statusChart) _statusChart.resize(); } catch (e) { }
}

if (typeof window !== 'undefined') {
    window.addEventListener('beforeprint', resizeReportCharts);
    window.addEventListener('afterprint', resizeReportCharts);
}

function printReport() {
    if (!_barChart || !_donutChart || !_statusChart) {
        initReports();
    }
    resizeReportCharts();
    window.print();
}
window.printReport = printReport;

function exportReportCSV() {
    const activeTbl = document.getElementById('report-view-' + _currentReportTab);
    if (!activeTbl) return;
    const table = activeTbl.querySelector('table');
    if (!table) return;

    let csv = [];
    for (let row of table.rows) {
        let cols = Array.from(row.cells).map(cell => `"${cell.textContent.trim().replace(/"/g, '""')}"`);
        csv.push(cols.join(','));
    }

    const blob = new Blob([csv.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `report-${_currentReportTab}-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}
window.exportReportCSV = exportReportCSV;

function exportVisibleTableCSV(tableId, filenamePrefix) {
    const table = document.getElementById(tableId);
    if (!table) return;

    const headerCells = Array.from(table.querySelectorAll('thead th'));
    const columns = headerCells
        .map((cell, index) => ({ index, label: cell.textContent.trim() }))
        .filter(column => column.label && !/^(actions|action)$/i.test(column.label));
    const rows = Array.from(table.querySelectorAll('tbody tr'))
        .filter(row => row.style.display !== 'none' && row.cells.length > 0 && !row.querySelector('.table-empty'))
        .map(row => columns.map(column => row.cells[column.index]?.textContent.trim() || ''));

    if (rows.length === 0) {
        alert('There are no visible rows to export.');
        return;
    }

    const escapeCsvCell = value => `"${String(value).replace(/"/g, '""')}"`;
    const csv = [[...columns.map(column => column.label)], ...rows]
        .map(row => row.map(escapeCsvCell).join(','))
        .join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

function exportProductsCSV() {
    exportVisibleTableCSV('products-table', 'products');
}
window.exportProductsCSV = exportProductsCSV;

function exportStockInCSV() {
    exportVisibleTableCSV('stock-in-table', 'stock-in');
}
window.exportStockInCSV = exportStockInCSV;

function exportStockOutCSV() {
    exportVisibleTableCSV('stock-out-table', 'stock-out');
}
window.exportStockOutCSV = exportStockOutCSV;

function exportAdjustmentsCSV() {
    exportVisibleTableCSV('adj-table', 'adjustments');
}
window.exportAdjustmentsCSV = exportAdjustmentsCSV;

function exportAuditCSV() {
    exportVisibleTableCSV('audit-table', 'audit-trail');
}
window.exportAuditCSV = exportAuditCSV;

function exportProductStockCSV() {
    exportVisibleTableCSV('stock-table', 'product-stock');
}
window.exportProductStockCSV = exportProductStockCSV;


let _editingStockRow = null;
let _stkFileBase64 = null;
let _stkFileName = '';
let _stkAttachmentRemoved = false;

function openAddProductModal() {
    _editingStockRow = null;
    window._editingStockRow = null;
    window._originalEditingTag = '';

    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
    setVal('stk-product-name', '');
    setVal('stk-category', '');
    setVal('stk-brand-model', '');
    setVal('stk-product-number', '');
    setVal('stk-department', '');
    setVal('stk-client-tag', '');
    setVal('stk-serial-number', '');
    setVal('stk-project', '');
    setVal('stk-date-received', '');
    setVal('stk-warranty', '');
    setVal('stk-issued-do', '');
    setVal('stk-status', 'In Stock');
    setVal('stk-description', '');
    setVal('stk-remarks', '');
    setVal('stk-price', '');





    // Auto generate initial Client Tag
    if (typeof window.autoGenerateCurrentProductId === 'function') {
        window.autoGenerateCurrentProductId();
    } else {
        setVal('stk-stock-id', '');
    }

    _stkFileBase64 = null;
    _stkFileName = '';
    window._stkFileBase64 = null;
    window._stkFileName = '';
    _stkAttachmentRemoved = false;
    window._stkAttachmentRemoved = false;

    const card = document.getElementById('stk-attachment-preview-card');
    if (card) card.style.display = 'none';
    const fileInput = document.getElementById('stk-attachment');
    if (fileInput) fileInput.value = '';

    const modal = document.getElementById('stock-modal');
    if (modal) {
        modal.querySelector('.modal-header h2').textContent = 'Add Product';
        const saveBtn = document.getElementById('stock-modal-save-btn') || modal.querySelector('.modal-footer .btn-primary');
        if (saveBtn) {
            saveBtn.textContent = 'Save Product';
            saveBtn.disabled = false;
        }
        modal.classList.remove('hidden');
    }
}
window.openAddProductModal = openAddProductModal;

function closeStockModal() {
    _editingStockRow = null;
    window._editingStockRow = null;
    window._originalEditingTag = '';
    _stkFileBase64 = null;
    _stkFileName = '';
    window._stkFileBase64 = null;
    window._stkFileName = '';
    const modal = document.getElementById('stock-modal');
    if (modal) modal.classList.add('hidden');
}
window.closeStockModal = closeStockModal;

function closeStockModalOnOverlay(e) {
    if (e.target === document.getElementById('stock-modal')) closeStockModal();
}
window.closeStockModalOnOverlay = closeStockModalOnOverlay;

function handleStockModalFileSelected(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    if (!validateAttachmentFileSize(file)) {
        e.target.value = '';
        return;
    }

    _stkAttachmentRemoved = false;
    window._stkAttachmentRemoved = false;
    _stkFileName = file.name;
    window._stkFileName = file.name;

    const reader = new FileReader();
    reader.onload = evt => {
        _stkFileBase64 = evt.target.result;
        window._stkFileBase64 = evt.target.result;
        showModalAttachmentPreview(_stkFileBase64, _stkFileName, file.size);
    };
    reader.readAsDataURL(file);
}
window.handleStockModalFileSelected = handleStockModalFileSelected;

function showModalAttachmentPreview(urlOrBase64, name, sizeBytes) {
    const card = document.getElementById('stk-attachment-preview-card');
    const img = document.getElementById('stk-preview-img');
    const icon = document.getElementById('stk-preview-icon');
    const nameEl = document.getElementById('stk-preview-filename');
    const sizeEl = document.getElementById('stk-preview-filesize');

    if (!card) return;

    if (!urlOrBase64) {
        card.style.display = 'none';
        return;
    }

    const isImg = urlOrBase64.startsWith('data:image/') || /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(name || urlOrBase64);

    if (isImg) {
        if (img) {
            img.src = urlOrBase64;
            img.style.display = 'block';
        }
        if (icon) icon.style.display = 'none';
    } else {
        if (img) img.style.display = 'none';
        if (icon) icon.style.display = 'flex';
    }

    if (nameEl) nameEl.textContent = name || 'Attachment';
    if (sizeEl) {
        sizeEl.textContent = sizeBytes ? `${(sizeBytes / 1024).toFixed(1)} KB` : 'Attached';
    }

    card.style.display = 'flex';
}
window.showModalAttachmentPreview = showModalAttachmentPreview;

function clearStockModalAttachment() {
    _stkFileBase64 = null;
    _stkFileName = '';
    window._stkFileBase64 = null;
    window._stkFileName = '';
    _stkAttachmentRemoved = true;
    window._stkAttachmentRemoved = true;

    const fileInput = document.getElementById('stk-attachment');
    if (fileInput) fileInput.value = '';

    const card = document.getElementById('stk-attachment-preview-card');
    if (card) card.style.display = 'none';
}
window.clearStockModalAttachment = clearStockModalAttachment;

function previewModalAttachment() {
    const current = _stkFileBase64 || window._stkFileBase64;
    const name = _stkFileName || window._stkFileName;
    if (!current) return;

    const isImg = current.startsWith('data:image/') || /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(name || current);
    if (isImg && typeof window.openLightbox === 'function') {
        window.openLightbox(current);
    } else if (typeof window.openAttachmentOutside === 'function') {
        window.openAttachmentOutside(current, name);
    }
}
window.previewModalAttachment = previewModalAttachment;

function editProductRow(btn) {
    const tr = btn.closest('tr');
    _editingStockRow = tr;
    window._editingStockRow = tr;


    const p = tr._productData || {};
    const cells = tr.cells;

    // Record the original tag so the save handler can detect if it was changed
    window._originalEditingTag = p.client_tag_number || cells[0]?.textContent.trim() || '';

    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
    setVal('stk-stock-id', p.client_tag_number || cells[0]?.textContent.trim() || '');
    setVal('stk-product-name', p.item_name || cells[1]?.textContent.trim() || 'Item');
    setVal('stk-category', p.category || cells[2]?.textContent.trim() || 'General');
    setVal('stk-serial-number', p.serial_number || (false ? '' : cells[3]?.textContent.trim()) || '');
    setVal('stk-project', p.project || (false ? '' : cells[4]?.textContent.trim()) || '');
    setVal('stk-date-received', p.date_received || (false ? '' : cells[5]?.textContent.trim()) || '');
    setVal('stk-issued-do', p.issued_do || (false ? '' : cells[6]?.textContent.trim()) || '');

    let currentStatus = p.status || cells[7]?.textContent.trim() || 'In Stock';
    if (currentStatus.toLowerCase() === 'available') currentStatus = 'In Stock';
    const statusSel = document.getElementById('stk-status');
    if (statusSel) {
        [...statusSel.options].forEach(o => {
            if (o.value.toLowerCase() === 'available' || o.textContent.trim().toLowerCase() === 'available') {
                o.remove();
            }
        });
        let matched = false;
        [...statusSel.options].forEach(o => {
            if (o.value.toLowerCase() === currentStatus.toLowerCase()) {
                o.selected = true;
                matched = true;
            }
        });
        if (!matched && currentStatus && currentStatus.toLowerCase() !== 'available') {
            const opt = new Option(currentStatus, currentStatus, true, true);
            statusSel.add(opt);
        } else if (!matched) {
            statusSel.value = 'In Stock';
        }
    }

    setVal('stk-warranty', p.warranty_description || (false ? '' : cells[8]?.textContent.trim()) || '');
    setVal('stk-remarks', p.remarks || (false ? '' : cells[9]?.textContent.trim()) || '');

    _stkAttachmentRemoved = false;
    window._stkAttachmentRemoved = false;
    _stkFileBase64 = null;
    _stkFileName = '';
    window._stkFileBase64 = null;
    window._stkFileName = '';

    if (p.attachments) {
        let existingUrl = '';
        let existingName = 'Attachment';
        if (typeof p.attachments === 'string') {
            try {
                const parsed = JSON.parse(p.attachments);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    existingUrl = parsed[0].data || parsed[0].url || '';
                    existingName = parsed[0].name || 'Attachment';
                } else if (typeof parsed === 'object' && parsed !== null) {
                    existingUrl = parsed.data || parsed.url || '';
                    existingName = parsed.name || 'Attachment';
                }
            } catch (e) {
                existingUrl = p.attachments;
                existingName = p.attachments.split('/').pop() || 'Attachment';
            }
        } else if (typeof p.attachments === 'object') {
            if (Array.isArray(p.attachments) && p.attachments.length > 0) {
                existingUrl = p.attachments[0].data || p.attachments[0].url || '';
                existingName = p.attachments[0].name || 'Attachment';
            } else {
                existingUrl = p.attachments.data || p.attachments.url || '';
                existingName = p.attachments.name || 'Attachment';
            }
        }

        if (existingUrl) {
            _stkFileBase64 = existingUrl;
            _stkFileName = existingName;
            window._stkFileBase64 = existingUrl;
            window._stkFileName = existingName;
            showModalAttachmentPreview(existingUrl, existingName);
        } else {
            showModalAttachmentPreview(null);
        }
    } else {
        showModalAttachmentPreview(null);
    }

    const fileInput = document.getElementById('stk-attachment');
    if (fileInput) fileInput.value = '';

    const modal = document.getElementById('stock-modal');
    if (modal) {
        modal.querySelector('.modal-header h2').textContent = 'Edit Product';
        const saveBtn = document.getElementById('stock-modal-save-btn') || modal.querySelector('.modal-footer .btn-primary');
        if (saveBtn) {
            saveBtn.textContent = 'Update Product';
            saveBtn.disabled = false;
        }
        modal.classList.remove('hidden');
    }
}
window.editProductRow = editProductRow;

async function handleProductModalSave() {
    const getVal = id => (document.getElementById(id)?.value || '').trim();

    const itemName = getVal('stk-product-name');
    const category = getVal('stk-category');
    const stockId = getVal('stk-stock-id');
    const clientTag = getVal('stk-client-tag');
    const department = getVal('stk-department');
    const serialNumber = getVal('stk-serial-number');
    const project = getVal('stk-project');
    const dateReceived = getVal('stk-date-received');
    const issuedDo = getVal('stk-issued-do');
    const warranty = getVal('stk-warranty');
    const status = getVal('stk-status') || 'In Stock';
    const remarks = getVal('stk-remarks');

    if (!itemName || !category) {
        alert('Please fill in Item Name and Category.');
        return;
    }

    const saveBtn = document.getElementById('stock-modal-save-btn');
    const editingRow = _editingStockRow || window._editingStockRow;
    const defaultBtnText = editingRow ? 'Update Product' : 'Save Product';
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = editingRow ? 'Updating…' : 'Saving…';
    }

    const fileData = _stkFileBase64 || window._stkFileBase64;
    const fileName = _stkFileName || window._stkFileName || 'Attachment';
    const attachments = (fileData && !_stkAttachmentRemoved && !window._stkAttachmentRemoved)
        ? [{ name: fileName, data: fileData }]
        : null;

    const payload = {
        item_name: itemName,
        category: category,
        client_tag_number: clientTag || stockId || null,
        serial_number: serialNumber || null,
        project: project || department || null,
        date_received: dateReceived || null,
        issued_do: issuedDo || null,
        warranty_description: warranty || null,
        status: status,
        remarks: remarks || null,
        attachments: attachments
    };

    const productsTable = window.PRODUCTS_TABLE || 'products';

    try {
        if (editingRow) {
            const productId = editingRow.dataset?.productId || editingRow._productData?.product_id;
            const origTag = window._originalEditingTag || payload.client_tag_number;
            const filter = productId
                ? { product_id: `eq.${productId}` }
                : { client_tag_number: `eq.${origTag}` };

            const res = await sbUpdate(productsTable, filter, payload);
            if (res?.error) {
                throw new Error(res.error.message || res.error.error || 'Failed to update product.');
            }
            if (typeof logAudit === 'function') {
                logAudit('Edited', 'Products', `${getCurrentUser()} updated product "${itemName}" (${payload.client_tag_number || productId || ''})`, payload.client_tag_number || '', itemName);
            }
        } else {
            const res = await sbInsert(productsTable, payload);
            if (res?.error) {
                throw new Error(res.error.message || res.error.error || 'Failed to save product.');
            }
            if (typeof logAudit === 'function') {
                logAudit('Added', 'Products', `${getCurrentUser()} added product "${itemName}" (${payload.client_tag_number || ''})`, payload.client_tag_number || '', itemName);
            }
        }

        if (typeof window.loadProductsFromDB === 'function') {
            await window.loadProductsFromDB();
        }
        closeStockModal();
    } catch (err) {
        console.error('handleProductModalSave error:', err);
        alert('Could not save product: ' + (err.message || err));
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = defaultBtnText;
        }
    }
}
window.handleProductModalSave = handleProductModalSave;

function cancelEditProduct() {
    if (typeof navigateToPage === 'function') navigateToPage('product-stock');
}
window.cancelEditProduct = cancelEditProduct;

async function saveEditProduct() {
    const getVal = id => (document.getElementById(id)?.value || '').trim();
    const stockId = getVal('ep-stock-id');
    const category = getVal('ep-category');
    const productName = getVal('ep-product-name');
    const qtyIn = Math.max(0, toInteger(getVal('ep-qty-in')));
    const qtyOut = Math.max(0, toInteger(getVal('ep-qty-out')));
    const status = getVal('ep-status') || computeStockStatus(Math.max(0, qtyIn - qtyOut), '');
    const followupDate = getVal('ep-followup-date') || null;
    const followupNotes = getVal('ep-followup-notes') || null;

    if (!stockId || !productName) {
        alert('Please fill in Stock ID and Product Name.');
        return;
    }

    try {
        if (typeof sbUpdate === 'function') {
            const res = await sbUpdate(PRODUCT_STOCK_TABLE, { 'stock_id': `eq.${stockId}` }, {
                product_name: productName,
                category: category,
                qty_in: qtyIn,
                qty_out: qtyOut,
                status: status,
                followup_date: followupDate,
                followup_notes: followupNotes
            });
            if (res?.error) throw new Error(res.error.message || 'Failed to update stock record.');
        }
        if (typeof logAudit === 'function') {
            logAudit('Edited', 'Product Stock', `${getCurrentUser()} updated "${productName}" (${stockId})`, stockId, productName);
        }
        if (typeof loadProductStockFromDB === 'function') await loadProductStockFromDB();
        cancelEditProduct();
    } catch (err) {
        console.error('saveEditProduct error:', err);
        alert('Could not update product: ' + (err.message || err));
    }
}
window.saveEditProduct = saveEditProduct;


// ======== 5. STOCK IN MODAL & CONTEXT MENU ========

let _editingStockInRow = null;
let _siActiveBtn = null;

function openStockInModal() {
    if (typeof window.populateLinkedProductDropdowns === 'function') window.populateLinkedProductDropdowns();
    bindMovementInputListeners();
    const modal = document.getElementById('stock-in-modal');
    if (modal) modal.classList.remove('hidden');
    autoCalculateStockInBalance();
}
window.openStockInModal = openStockInModal;

async function autoCalculateStockInBalance() {
    const stockId = document.getElementById('si-stock-id')?.value.trim() || '';
    const qtyInEl = document.getElementById('si-qty-in');
    const qtyIn = parseInt(qtyInEl?.value, 10) || 0;
    const balanceInput = document.getElementById('si-balance');
    if (!balanceInput) return;

    let available = 0;
    if (qtyInEl && qtyInEl.dataset.available !== undefined && qtyInEl.dataset.available !== '') {
        available = parseInt(qtyInEl.dataset.available, 10) || 0;
    } else if (window._stockBalanceMap && stockId && window._stockBalanceMap[stockId.toLowerCase()] !== undefined) {
        available = window._stockBalanceMap[stockId.toLowerCase()];
    } else {
        const stockRows = document.querySelectorAll('#stock-tbody tr');
        for (let tr of stockRows) {
            const sid = tr.cells[0]?.textContent.trim();
            if (sid && stockId && sid.toLowerCase() === stockId.toLowerCase()) {
                const bal = parseInt(tr.cells[5]?.textContent.replace(/,/g, '').trim() || '0', 10) || 0;
                available = bal;
                break;
            }
        }
        if (available === 0 && stockId) {
            try {
                if (typeof getAuthoritativeStockBalanceMap === 'function') {
                    const { stockMap } = await getAuthoritativeStockBalanceMap();
                    if (stockMap[stockId.toLowerCase()] !== undefined) {
                        available = stockMap[stockId.toLowerCase()].balance || 0;
                    }
                } else if (typeof sbSelectAll === 'function') {
                    const { data: siRows } = await sbSelectAll(STOCK_IN_TABLE, { 'stock_id': `eq.${stockId}` });
                    const { data: soRows } = await sbSelectAll(STOCK_OUT_TABLE, { 'stock_id': `eq.${stockId}` });
                    const totalIn = (siRows || []).reduce((s, r) => s + (parseInt(r.qty_in) || 0), 0);
                    const totalOut = (soRows || []).reduce((s, r) => s + (parseInt(r.qty_out) || 0), 0);
                    available = Math.max(0, totalIn - totalOut);
                }
            } catch (e) { }
        }
    }

    let baseStock = available;
    if (_editingStockInRow) {
        const origQtyIn = parseInt(_editingStockInRow.dataset.originalQtyIn || _editingStockInRow.cells[3]?.textContent || '0', 10) || 0;
        baseStock = Math.max(0, available - origQtyIn);
    }

    const calculatedBalance = Math.max(0, baseStock + qtyIn);
    balanceInput.value = calculatedBalance;
}
window.autoCalculateStockInBalance = autoCalculateStockInBalance;

function bindMovementInputListeners() {
    const stockInQtyInput = document.getElementById('si-qty-in');
    if (stockInQtyInput && !stockInQtyInput.dataset.bound) {
        stockInQtyInput.addEventListener('input', autoCalculateStockInBalance);
        stockInQtyInput.dataset.bound = 'true';
    }
    const stockInIdInput = document.getElementById('si-stock-id');
    if (stockInIdInput && !stockInIdInput.dataset.bound) {
        stockInIdInput.addEventListener('change', autoCalculateStockInBalance);
        stockInIdInput.addEventListener('blur', autoCalculateStockInBalance);
        stockInIdInput.dataset.bound = 'true';
    }

    const stockOutQtyInput = document.getElementById('so-qty-out');
    if (stockOutQtyInput && !stockOutQtyInput.dataset.bound) {
        stockOutQtyInput.addEventListener('input', autoCalculateStockOutBalance);
        stockOutQtyInput.dataset.bound = 'true';
    }
    const stockOutIdInput = document.getElementById('so-stock-id');
    if (stockOutIdInput && !stockOutIdInput.dataset.bound) {
        stockOutIdInput.addEventListener('change', autoCalculateStockOutBalance);
        stockOutIdInput.addEventListener('blur', autoCalculateStockOutBalance);
        stockOutIdInput.dataset.bound = 'true';
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindMovementInputListeners);
} else {
    bindMovementInputListeners();
}

function closeStockInModal() {
    _editingStockInRow = null;
    resetModalAttachment('si');
    const modal = document.getElementById('stock-in-modal');
    if (modal) {
        modal.classList.add('hidden');
        const title = modal.querySelector('.modal-header h2');
        if (title) title.textContent = 'Add Stock In Record';
        const btn = modal.querySelector('.modal-footer .btn-primary');
        if (btn) btn.textContent = 'Save Record';
    }
    clearStockInModal();
}
window.closeStockInModal = closeStockInModal;

function closeStockInModalOnOverlay(e) {
    if (e.target === document.getElementById('stock-in-modal')) closeStockInModal();
}
window.closeStockInModalOnOverlay = closeStockInModalOnOverlay;

function clearStockInModal() {
    ['si-stock-id', 'si-product-name', 'si-category', 'si-qty-in', 'si-balance', 'si-price', 'si-linked-product', 'si-followup-date', 'si-followup-notes'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    const idEl = document.getElementById('si-stock-id');
    const nameEl = document.getElementById('si-product-name');
    const catEl = document.getElementById('si-category');
    if (idEl) { idEl.readOnly = false; idEl.style.backgroundColor = ''; idEl.style.cursor = ''; }
    if (nameEl) { nameEl.readOnly = false; nameEl.style.backgroundColor = ''; nameEl.style.cursor = ''; }
    if (catEl) { catEl.readOnly = false; catEl.style.backgroundColor = ''; catEl.style.cursor = ''; }
    const balEl = document.getElementById('si-balance');
    if (balEl) { balEl.readOnly = true; balEl.value = '0'; }
    const qtyInEl = document.getElementById('si-qty-in');
    if (qtyInEl) delete qtyInEl.dataset.available;
}
window.clearStockInModal = clearStockInModal;

async function saveStockInRecord() {
    if (window._savingStockIn) return;
    window._savingStockIn = true;
    const saveBtn = document.querySelector('#stock-in-modal .modal-footer .btn-primary');
    const originalBtnText = saveBtn?.textContent || 'Save Record';
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';
    }
    try {
        const stockId = getElementValue('si-stock-id');
        const name = getElementValue('si-product-name');
        const category = getElementValue('si-category');
        const qtyIn = document.getElementById('si-qty-in')?.value || '0';
        const qtyOut = '0';
        const balance = document.getElementById('si-balance')?.value || '0';
        const price = document.getElementById('si-price')?.value || '0';
        const followupDate = document.getElementById('si-followup-date')?.value || null;
        const followupNotes = document.getElementById('si-followup-notes')?.value.trim() || null;
        const linkedProductId = _parseLinkedProductId(document.getElementById('si-linked-product')?.value);

        if (!stockId || !name || !category) {
            alert('Please fill in Stock ID, Product Name, and Category.');
            return;
        }

        const qtyInNum = Math.max(0, toInteger(qtyIn));
        const qtyOutNum = parseInt(qtyOut) || 0;
        if (qtyInNum <= 0) {
            alert('Qty In must be greater than 0');
            return;
        }
        const balNum = Math.max(0, toInteger(balance, qtyInNum - qtyOutNum));
        const siAttach = getModalAttachment('si');
        const costNum = Math.max(0, toNumber(price));
        const formattedPrice = costNum.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
        // Status will be computed by recalcProductStockByStockId after DB writes
        // Pass empty status; recalc will update product_stock, stock_in, stock_out, products tables + DOM
        const dbPayload = {
            stock_id: stockId,
            product_name: name,
            category: category,
            qty_in: qtyInNum,
            qty_out: qtyOutNum,
            status: '',
            attachment_id: siAttach ? JSON.stringify({ name: siAttach.name, data: siAttach.base64 }) : null,
            product_id: linkedProductId || null
        };
        const stockInLogPayload = {
            stock_id: stockId,
            product_name: name,
            category: category,
            qty_in: qtyInNum,
            balance: balNum,
            cost: costNum,
            status: '',
            attachment_id: siAttach ? JSON.stringify({ name: siAttach.name, data: siAttach.base64 }) : null,
            followup_date: followupDate || null,
            followup_notes: followupNotes || null
        };

        let insertedId = stockId;
        if (_editingStockInRow && typeof sbUpdate === 'function') {
            const dbId = _editingStockInRow.dataset.editingId || _editingStockInRow.dataset.id;
            const oldQtyIn = parseInt(_editingStockInRow.cells[3]?.textContent.trim() || '0', 10) || 0;
            const delta = qtyInNum - oldQtyIn; // e.g. 10-50 = -40
            // 1) update stock_in log - RLS disabled, but handle old rows where dataset.id is stock_id not uuid
            if (dbId) {
                let { error: logErr } = await sbUpdate(STOCK_IN_TABLE, { 'id': `eq.${dbId}` }, stockInLogPayload);
                if (logErr && logErr.code === 'NO_MATCH') {
                    // fallback: old rows stored stock_id as id, try stock_id filter
                    const fb = await sbUpdate(STOCK_IN_TABLE, { 'stock_id': `eq.${stockId}` }, stockInLogPayload);
                    logErr = fb.error;
                }
                if (logErr) {
                    console.warn('Stock In log update error:', logErr);
                    alert('Failed to update Stock In: ' + (logErr.message || JSON.stringify(logErr)));
                    return;
                }
            }
        } else if (typeof sbInsert === 'function') {
            // Preserve any existing opening balance in product_stock that has no stock_in/stock_out rows yet
            if (typeof sbSelectAll === 'function' && typeof sbSelect === 'function') {
                try {
                    const [{ data: existingIns }, { data: existingOuts }, { data: existingPs }] = await Promise.all([
                        sbSelectAll(STOCK_IN_TABLE, { 'stock_id': `eq.${stockId}` }),
                        sbSelectAll(STOCK_OUT_TABLE, { 'stock_id': `eq.${stockId}` }),
                        sbSelect(PRODUCT_STOCK_TABLE, { 'stock_id': `eq.${stockId}` })
                    ]);
                    const psRow = Array.isArray(existingPs) ? existingPs[0] : existingPs;
                    if (psRow) {
                        const prevQtyIn = toInteger(psRow.qty_in);
                        const prevQtyOut = toInteger(psRow.qty_out);
                        if ((!existingIns || existingIns.length === 0) && prevQtyIn > 0) {
                            await sbInsert(STOCK_IN_TABLE, {
                                stock_id: stockId,
                                product_name: psRow.product_name || name,
                                category: psRow.category || category,
                                qty_in: prevQtyIn,
                                balance: Math.max(0, prevQtyIn - prevQtyOut),
                                cost: 0,
                                status: psRow.status || 'In Stock'
                            });
                        }
                        if ((!existingOuts || existingOuts.length === 0) && prevQtyOut > 0) {
                            await sbInsert(STOCK_OUT_TABLE, {
                                stock_id: stockId,
                                product_name: psRow.product_name || name,
                                category: psRow.category || category,
                                qty_out: prevQtyOut,
                                balance: Math.max(0, prevQtyIn - prevQtyOut),
                                status: psRow.status || 'In Stock'
                            });
                        }
                    }
                } catch (seedErr) {
                    console.warn('Opening stock seed check notice:', seedErr);
                }
            }

            // 1) Insert into stock_in log table (this is what Supabase Table Editor shows)
            const logRes = await sbInsert(STOCK_IN_TABLE, stockInLogPayload);
            if (logRes.data) insertedId = logRes.data.id || stockId;
            if (logRes.error) {
                console.warn('Stock In log save error:', logRes.error);
                alert('Failed to save Stock In to database: ' + (logRes.error.message || JSON.stringify(logRes.error)));
                return;
            }

        }

        if (_editingStockInRow) {
            const prevQtyIn = _editingStockInRow.cells[3].textContent.trim();
            _editingStockInRow.cells[0].textContent = stockId;
            _editingStockInRow.cells[1].textContent = name;
            _editingStockInRow.cells[2].textContent = category;
            _editingStockInRow.cells[3].textContent = qtyIn;
            _editingStockInRow.cells[3].className = 'cell-qty-in';
            _editingStockInRow.cells[4].textContent = balNum;
            if (_editingStockInRow._stockInData) _editingStockInRow._stockInData.cost = costNum;
            const editStatus = computeStockStatus(balNum, '');
            _editingStockInRow.dataset.followupDate = followupDate || '';
            _editingStockInRow.dataset.followupNotes = followupNotes || '';
            _editingStockInRow.dataset.status = editStatus;
            if (siAttach?.base64) {
                _editingStockInRow.dataset.attachment = JSON.stringify({ url: siAttach.base64, name: siAttach.name });
            } else if (_modalAttachState['si']?.removed) {
                delete _editingStockInRow.dataset.attachment;
            }
            logAudit('Edited', 'Stock In', `${getCurrentUser()} updated Stock In for "${name}" (ID: ${stockId}) [Qty In: ${prevQtyIn} -> ${qtyIn}, Balance: ${balance}]`, stockId, name);
            _editingStockInRow = null;
        } else {
            const tbody = document.getElementById('stock-in-tbody');
            if (tbody) {
                const tr = document.createElement('tr');
                if (insertedId) tr.dataset.id = insertedId;
                tr.dataset.followupDate = followupDate || '';
                tr.dataset.followupNotes = followupNotes || '';
                const newStatus = computeStockStatus(balNum, '');
                tr.dataset.status = newStatus;
                if (siAttach?.base64) {
                    tr.dataset.attachment = JSON.stringify({ url: siAttach.base64, name: siAttach.name });
                }
                tr.innerHTML = `
                <td class="cell-muted">${escapeHtml(stockId)}</td>
                <td class="cell-bold">${escapeHtml(name)}</td>
                <td class="cell-muted">${escapeHtml(category)}</td>
                <td class="cell-qty-in">${qtyIn}</td>
                <td>${balNum}</td>
                <td><button class="dots-btn" title="More" onclick="openStockInMenu(this)"><i class="ph ph-dots-three"></i></button></td>
            `;
                tbody.insertBefore(tr, tbody.firstChild);
            }
            logAudit('Added', 'Stock In', `${getCurrentUser()} logged Stock In for "${name}" (ID: ${stockId}) with Qty In: +${qtyIn}, Balance: ${balNum}, Price: BND ${formattedPrice}`, stockId, name);
        }

        await recalcProductStockByStockId(stockId);
        if (typeof loadStockInFromDB === 'function') await loadStockInFromDB();

        saveAllMovementTables();
        updateDashboardStats();
        closeStockInModal();
        document.getElementById('stock-in-empty')?.classList.add('hidden');
    } finally {
        window._savingStockIn = false;
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = originalBtnText;
        }
    }
}
window.saveStockInRecord = saveStockInRecord;

function openStockInMenu(btn) {
    const menu = document.getElementById('stock-in-context-menu');
    if (!menu || !btn) return;
    _siActiveBtn = btn;
    const rect = btn.getBoundingClientRect();
    menu.style.top = (rect.bottom + window.scrollY + 4) + 'px';
    menu.style.left = (rect.left + window.scrollX - menu.offsetWidth + rect.width) + 'px';
    menu.classList.remove('hidden');
    setTimeout(() => document.addEventListener('click', closeStockInMenuOutside, { once: true }), 10);
}
window.openStockInMenu = openStockInMenu;

function closeStockInMenuOutside(e) {
    const menu = document.getElementById('stock-in-context-menu');
    if (menu && !menu.contains(e.target)) menu.classList.add('hidden');
}
window.closeStockInMenuOutside = closeStockInMenuOutside;

async function deleteStockInRow() {
    if (_siActiveBtn) {
        const row = _siActiveBtn.closest('tr');
        if (row) {
            const dbId = row.dataset.id;
            const sid = row.cells[0]?.textContent.trim();
            const sname = row.cells[1]?.textContent.trim();

            if (!confirm(`Are you sure you want to delete Stock In record for "${sname}" (ID: ${sid})?`)) {
                document.getElementById('stock-in-context-menu')?.classList.add('hidden');
                return;
            }

            if (typeof sbDelete === 'function') {
                if (dbId) {
                    // Guard: prevent negative master if Stock Out already consumed
                    const qtyInVal = parseInt(row.cells[3]?.textContent.trim() || '0', 10) || 0;
                    if (sid && sid !== '' && sid !== '-') {
                        const { data: ps } = await sbSelect(PRODUCT_STOCK_TABLE, { 'stock_id': `eq.${sid}` });
                        if (ps) {
                            const wouldBeQtyIn = (ps.qty_in || 0) - qtyInVal;
                            if (wouldBeQtyIn < (ps.qty_out || 0)) {
                                if (!confirm(`Deleting this Stock In (${qtyInVal}) will make stock negative (master qty_in ${ps.qty_in}  ${Math.max(0, wouldBeQtyIn)}, qty_out ${ps.qty_out}). Stock Out already used this stock. Continue?`)) {
                                    document.getElementById('stock-in-context-menu')?.classList.add('hidden');
                                    return;
                                }
                            }
                        }
                    }
                    const { error } = await sbDelete(STOCK_IN_TABLE, { 'id': `eq.${dbId}` });
                    if (error) console.warn('Stock In DB delete error:', error);
                    if (!error && sid && sid !== '' && sid !== '-') {
                        const { data: ps } = await sbSelect(PRODUCT_STOCK_TABLE, { 'stock_id': `eq.${sid}` });
                        if (ps) {
                            await recalcProductStockByStockId(sid);
                        }
                    }
                } else if (sid && sid !== '' && sid !== '-') {
                    const { error } = await sbDelete(STOCK_IN_TABLE, { 'stock_id': `eq.${sid}` });
                    if (error) console.warn('Stock In DB delete error:', error);
                }
            }

            row.remove();
            logAudit('Deleted', 'Stock In', `${getCurrentUser()} deleted Stock In entry for "${sname}" (ID: ${sid})`, sid, sname);
            saveAllMovementTables();
            updateDashboardStats();
        }
    }
    document.getElementById('stock-in-context-menu')?.classList.add('hidden');
    const rows = document.querySelectorAll('#stock-in-tbody tr');
    if (rows.length === 0) document.getElementById('stock-in-empty')?.classList.remove('hidden');
}
window.deleteStockInRow = deleteStockInRow;

function editStockInRow() {
    document.getElementById('stock-in-context-menu')?.classList.add('hidden');
    if (!_siActiveBtn) return;
    _editingStockInRow = _siActiveBtn.closest('tr');
    if (!_editingStockInRow) return;

    const cells = _editingStockInRow.cells;
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };

    setVal('si-stock-id', cells[0]?.textContent.trim());
    setVal('si-product-name', cells[1]?.textContent.trim());
    setVal('si-category', cells[2]?.textContent.trim());
    setVal('si-qty-in', cells[3]?.textContent.trim());
    setVal('si-balance', cells[4]?.textContent.trim());
    const siCost = _editingStockInRow._stockInData?.cost;
    // si-price is type="number" — set the raw number (formatted values are rejected)
    setVal('si-price', (siCost != null && siCost !== '' && parseFloat(siCost) > 0)
        ? String(parseFloat(siCost))
        : '');
    setVal('si-followup-date', _editingStockInRow.dataset.followupDate || '');
    setVal('si-followup-notes', _editingStockInRow.dataset.followupNotes || '');

    // Store the database row id for use in update
    _editingStockInRow.dataset.editingId = _editingStockInRow.dataset.id || '';
    _editingStockInRow.dataset.originalQtyIn = cells[3]?.textContent.trim() || '0';

    // Preload existing attachment if present (from dataset or legacy cell)
    resetModalAttachment('si');
    const attRaw = _editingStockInRow.dataset.attachment;
    if (attRaw) {
        try {
            const att = typeof attRaw === 'string' && attRaw.startsWith('{') ? JSON.parse(attRaw) : attRaw;
            const url = att.data || att.url || att;
            const name = att.name || 'attachment';
            _modalAttachState['si'] = {
                base64: url,
                name: name,
                removed: false
            };
            _renderModalAttachPreview('si', url, name);
        } catch (e) {
            _modalAttachState['si'] = {
                base64: attRaw,
                name: 'attachment',
                removed: false
            };
            _renderModalAttachPreview('si', attRaw, 'attachment');
        }
    } else {
        const attachCell = cells[8];
        const imgEl = attachCell ? attachCell.querySelector('img') : null;
        const docEl = attachCell ? attachCell.querySelector('.attachment-thumb[data-url]') : null;
        if (imgEl && imgEl.src) {
            _modalAttachState['si'] = {
                base64: imgEl.src,
                name: imgEl.alt || 'attachment.jpg',
                removed: false
            };
            _renderModalAttachPreview('si', imgEl.src, imgEl.alt || 'attachment.jpg');
        } else if (docEl && docEl.dataset.url) {
            _modalAttachState['si'] = {
                base64: docEl.dataset.url,
                name: docEl.dataset.name || 'attachment.pdf',
                removed: false
            };
            _renderModalAttachPreview('si', docEl.dataset.url, docEl.dataset.name || 'attachment.pdf');
        }
    }

    if (typeof window.populateLinkedProductDropdowns === 'function') {
        window.populateLinkedProductDropdowns();
    }

    const siSelect = document.getElementById('si-linked-product');
    const currentName = cells[1]?.textContent.trim().toLowerCase();
    const currentTag = cells[0]?.textContent.trim().toLowerCase();
    _selectLinkedProductOption(siSelect, currentTag, currentName, 'si-product-name', 'si-category');

    const modal = document.getElementById('stock-in-modal');
    if (modal) {
        const title = modal.querySelector('.modal-header h2');
        if (title) title.textContent = 'Edit Stock In Record';
        const saveBtn = modal.querySelector('.modal-footer .btn-primary');
        if (saveBtn) saveBtn.textContent = 'Update Record';
        modal.classList.remove('hidden');
    }
}
window.editStockInRow = editStockInRow;

function _selectLinkedProductOption(selectEl, currentTag, currentName, nameInputId, catInputId) {
    if (!selectEl || (!currentTag && !currentName)) return;
    const opts = Array.from(selectEl.options).filter(o => o.value);
    const matchedOpt =
        (currentTag && opts.find(o => (o.dataset.tag || '').trim().toLowerCase() === currentTag)) ||
        (currentName && opts.find(o => (o.dataset.name || '').trim().toLowerCase() === currentName || o.textContent.trim().toLowerCase().includes(currentName)));
    if (matchedOpt) {
        selectEl.value = matchedOpt.value;
        const nameEl = document.getElementById(nameInputId);
        const catEl = document.getElementById(catInputId);
        if (nameEl) { nameEl.readOnly = true; nameEl.style.backgroundColor = '#f1f5f9'; nameEl.style.cursor = 'not-allowed'; }
        if (catEl) { catEl.readOnly = true; catEl.style.backgroundColor = '#f1f5f9'; catEl.style.cursor = 'not-allowed'; }
    }
}


// ======== 6. STOCK OUT MODAL & CONTEXT MENU ========

let _editingStockOutRow = null;
let _soActiveBtn = null;
let _savingStockOut = false;

async function autoCalculateStockOutBalance() {
    const stockId = document.getElementById('so-stock-id')?.value.trim() || '';
    const qtyOutEl = document.getElementById('so-qty-out');
    const balanceInput = document.getElementById('so-balance');
    if (!balanceInput || !qtyOutEl) return;

    let available = 0;
    if (qtyOutEl && qtyOutEl.dataset.available !== undefined && qtyOutEl.dataset.available !== '') {
        available = parseInt(qtyOutEl.dataset.available, 10) || 0;
    } else if (window._stockBalanceMap && stockId && window._stockBalanceMap[stockId.toLowerCase()] !== undefined) {
        available = window._stockBalanceMap[stockId.toLowerCase()];
    } else {
        const stockRows = document.querySelectorAll('#stock-tbody tr');
        for (let tr of stockRows) {
            const sid = tr.cells[0]?.textContent.trim();
            if (sid && stockId && sid.toLowerCase() === stockId.toLowerCase()) {
                const qtyIn = parseInt(tr.cells[3]?.textContent.replace(/,/g, '').trim() || '0', 10) || 0;
                const qtyOutRow = parseInt(tr.cells[4]?.textContent.replace(/,/g, '').trim() || '0', 10) || 0;
                available = Math.max(0, qtyIn - qtyOutRow);
                break;
            }
        }
        // DB fallback if DOM not loaded or stale
        if (available === 0 && stockId && typeof sbSelectAll === 'function') {
            try {
                const { data: siRows } = await sbSelectAll(STOCK_IN_TABLE, { 'stock_id': `eq.${stockId}` });
                const { data: soRows } = await sbSelectAll(STOCK_OUT_TABLE, { 'stock_id': `eq.${stockId}` });
                const totalIn = (siRows || []).reduce((s, r) => s + (parseInt(r.qty_in) || 0), 0);
                const totalOut = (soRows || []).reduce((s, r) => s + (parseInt(r.qty_out) || 0), 0);
                available = Math.max(0, totalIn - totalOut);
            } catch (e) { }
        }
    }

    let maxAvailable = Math.max(0, available);
    if (_editingStockOutRow) {
        const origQtyOut = parseInt(_editingStockOutRow.dataset.originalQtyOut || _editingStockOutRow.cells[3]?.textContent || '0', 10) || 0;
        maxAvailable = Math.max(0, available + origQtyOut);
    }

    // Set max attribute on Qty Out field
    qtyOutEl.max = maxAvailable;

    let qtyOut = parseInt(qtyOutEl.value, 10) || 0;
    let warnEl = document.getElementById('so-qty-warn-msg');

    // STRICT: Qty out must not exceed available balance
    if (qtyOut > maxAvailable) {
        qtyOutEl.value = maxAvailable;
        qtyOut = maxAvailable;

        if (!warnEl && qtyOutEl.parentNode) {
            warnEl = document.createElement('div');
            warnEl.id = 'so-qty-warn-msg';
            warnEl.style.cssText = 'color:#ef4444; font-size:0.75rem; margin-top:4px; font-weight:600; display:flex; align-items:center; gap:4px;';
            qtyOutEl.parentNode.appendChild(warnEl);
        }
        if (warnEl) {
            warnEl.innerHTML = `<i class="ph ph-warning-circle"></i> Quantity Out cannot exceed available balance (${maxAvailable})`;
            warnEl.style.display = 'flex';
        }
        qtyOutEl.style.borderColor = '#ef4444';
        setTimeout(() => {
            if (qtyOutEl) qtyOutEl.style.borderColor = '';
            const el = document.getElementById('so-qty-warn-msg');
            if (el) el.remove();
        }, 3500);
    } else {
        if (warnEl) warnEl.remove();
        qtyOutEl.style.borderColor = '';
    }

    const calculatedBalance = Math.max(0, maxAvailable - qtyOut);
    balanceInput.value = calculatedBalance;
}
window.autoCalculateStockOutBalance = autoCalculateStockOutBalance;

function openStockOutModal() {
    _editingStockOutRow = null;
    closeStockOutModal();
    if (typeof window.populateLinkedProductDropdowns === 'function') window.populateLinkedProductDropdowns();
    const modal = document.getElementById('stock-out-modal');
    if (modal) {
        const title = modal.querySelector('.modal-header h2');
        if (title) title.textContent = 'Add Stock Out Record';
        const btn = modal.querySelector('.modal-footer .btn-primary');
        if (btn) btn.textContent = 'Save Record';
        modal.classList.remove('hidden');
    }
    autoCalculateStockOutBalance();
}
window.openStockOutModal = openStockOutModal;

function closeStockOutModal() {
    _editingStockOutRow = null;
    resetModalAttachment('so');
    const modal = document.getElementById('stock-out-modal');
    if (modal) {
        modal.classList.add('hidden');
        const title = modal.querySelector('.modal-header h2');
        if (title) title.textContent = 'Add Stock Out Record';
        const btn = modal.querySelector('.modal-footer .btn-primary');
        if (btn) btn.textContent = 'Save Record';
    }
    ['so-stock-id', 'so-product-name', 'so-category', 'so-qty-out', 'so-balance', 'so-linked-product', 'so-followup-date', 'so-followup-notes'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    const idEl = document.getElementById('so-stock-id');
    const nameEl = document.getElementById('so-product-name');
    const catEl = document.getElementById('so-category');
    if (idEl) { idEl.readOnly = false; idEl.style.backgroundColor = ''; idEl.style.cursor = ''; }
    if (nameEl) { nameEl.readOnly = false; nameEl.style.backgroundColor = ''; nameEl.style.cursor = ''; }
    if (catEl) { catEl.readOnly = false; catEl.style.backgroundColor = ''; catEl.style.cursor = ''; }
    const balEl = document.getElementById('so-balance');
    if (balEl) { balEl.readOnly = true; balEl.value = '0'; }
    const qtyOutEl = document.getElementById('so-qty-out');
    if (qtyOutEl) {
        qtyOutEl.style.borderColor = '';
        delete qtyOutEl.dataset.available;
        qtyOutEl.removeAttribute('max');
    }
    document.getElementById('so-qty-warn-msg')?.remove();
}
window.closeStockOutModal = closeStockOutModal;

function closeStockOutModalOnOverlay(e) {
    if (e.target === document.getElementById('stock-out-modal')) closeStockOutModal();
}
window.closeStockOutModalOnOverlay = closeStockOutModalOnOverlay;

async function saveStockOutRecord() {
    if (_savingStockOut) return;
    _savingStockOut = true;
    const saveBtn = document.querySelector('#stock-out-modal .btn-primary');
    if (saveBtn) saveBtn.disabled = true;
    let insertedId = null;
    try {
        const stockId = getElementValue('so-stock-id');
        const name = getElementValue('so-product-name');
        const category = getElementValue('so-category');
        const qtyOut = document.getElementById('so-qty-out')?.value || '0';
        const balance = document.getElementById('so-balance')?.value || '0';
        const followupDate = document.getElementById('so-followup-date')?.value || null;
        const followupNotes = document.getElementById('so-followup-notes')?.value.trim() || null;
        const linkedProductId = _parseLinkedProductId(document.getElementById('so-linked-product')?.value);

        if (!stockId || !name || !category) {
            alert('Please fill in Stock ID, Product Name, and Category.');
            return;
        }

        const now = new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
        const qtyOutNum = Math.max(0, toInteger(qtyOut));
        const balNum = Math.max(0, toInteger(balance));
        if (qtyOutNum <= 0) {
            alert('Qty Out must be greater than 0');
            return;
        }

        // Prevent over-issue beyond available balance for both new records and edits
        let maxAllowed = 0;
        const sidKey = (stockId || '').trim().toLowerCase();
        if (window._stockBalanceMap && window._stockBalanceMap[sidKey] !== undefined) {
            maxAllowed = window._stockBalanceMap[sidKey];
        } else {
            const stockRows = document.querySelectorAll('#stock-tbody tr');
            for (let tr of stockRows) {
                const sid = tr.cells[0]?.textContent.trim().toLowerCase();
                if (sid && sid === sidKey) {
                    const qIn = parseInt(tr.cells[3]?.textContent.replace(/,/g, '').trim() || '0', 10) || 0;
                    const qOut = parseInt(tr.cells[4]?.textContent.replace(/,/g, '').trim() || '0', 10) || 0;
                    maxAllowed = Math.max(0, qIn - qOut);
                    break;
                }
            }
            if (maxAllowed === 0 && stockId && typeof sbSelectAll === 'function') {
                try {
                    const { data: siRows } = await sbSelectAll(STOCK_IN_TABLE, { 'stock_id': `eq.${stockId}` });
                    const { data: soRows } = await sbSelectAll(STOCK_OUT_TABLE, { 'stock_id': `eq.${stockId}` });
                    const totalIn = (siRows || []).reduce((s, r) => s + (parseInt(r.qty_in) || 0), 0);
                    const totalOut = (soRows || []).reduce((s, r) => s + (parseInt(r.qty_out) || 0), 0);
                    maxAllowed = Math.max(0, totalIn - totalOut);
                } catch (e) { }
            }
        }

        if (_editingStockOutRow) {
            const origQtyOut = parseInt(_editingStockOutRow.dataset.originalQtyOut || _editingStockOutRow.cells[3]?.textContent || '0', 10) || 0;
            maxAllowed += origQtyOut;
        }

        if (qtyOutNum > maxAllowed) {
            alert(`Quantity Out cannot exceed available balance.\n\nMaximum available: ${maxAllowed}\nEntered: ${qtyOutNum}`);
            const qtyOutEl = document.getElementById('so-qty-out');
            if (qtyOutEl) {
                qtyOutEl.value = maxAllowed;
                autoCalculateStockOutBalance();
            }
            return;
        }
        const soAttach = getModalAttachment('so');

        // Persist to Supabase stock_out table
        // Status will be computed by recalcProductStockByStockId after DB writes
        const dbPayload = {
            stock_id: stockId,
            product_name: name,
            category: category,
            qty_out: qtyOutNum,
            balance: balNum,
            status: '',
            attachment_id: soAttach ? JSON.stringify({ name: soAttach.name, data: soAttach.base64 }) : null,
            followup_date: followupDate,
            followup_notes: followupNotes,
            product_id: linkedProductId || null
        };


        if (_editingStockOutRow && typeof sbUpdate === 'function') {
            // UPDATE existing row matched by database id (primary key), not stock_id
            const dbId = _editingStockOutRow.dataset.editingId || _editingStockOutRow.dataset.id;
            const filter = dbId ? { 'id': `eq.${dbId}` } : { 'stock_id': `eq.${stockId}` };
            const { error } = await sbUpdate(STOCK_OUT_TABLE, filter, dbPayload);
            if (error) {
                console.warn('Stock Out update error:', error.message || error);
                alert('Failed to save your changes to the database: ' + (error.message || JSON.stringify(error)) + '\n\nYour edits will not persist after refresh.');
                return;
            }
        } else if (typeof sbInsert === 'function') {
            // Ensure product_stock has this stock_id first to satisfy FK constraint.
            // Do NOT update qty_out/status here — recalcProductStockByStockId will do an
            // authoritative re-sum of ALL stock_out rows right after the insert.
            // Pre-computing newBal from parentStock.qty_out causes "Out of Stock" false-positives
            // because that field may be stale / never fully up-to-date.
            if (typeof sbSelect === 'function') {
                try {
                    const { data: parentStockResult } = await sbSelect(PRODUCT_STOCK_TABLE, { 'stock_id': `eq.${stockId}` });
                    const parentStock = parentStockResult && Array.isArray(parentStockResult) && parentStockResult.length > 0
                        ? parentStockResult[0]
                        : (parentStockResult && !Array.isArray(parentStockResult) ? parentStockResult : null);
                    if (!parentStock) {
                        // Parent row missing — create a placeholder so FK is satisfied.
                        // recalcProductStockByStockId will correct qty_in/qty_out/status.
                        await sbInsert(PRODUCT_STOCK_TABLE, {
                            stock_id: stockId,
                            product_name: name,
                            category: category,
                            qty_in: 0,
                            qty_out: 0,
                            status: 'Out of Stock',
                            attachment_id: null,
                            product_id: linkedProductId || null
                        });
                    } else if (typeof sbSelectAll === 'function') {
                        // Preserve any existing opening balance in product_stock that has no stock_in/stock_out rows yet
                        const [{ data: existingIns }, { data: existingOuts }] = await Promise.all([
                            sbSelectAll(STOCK_IN_TABLE, { 'stock_id': `eq.${stockId}` }),
                            sbSelectAll(STOCK_OUT_TABLE, { 'stock_id': `eq.${stockId}` })
                        ]);
                        const prevQtyIn = toInteger(parentStock.qty_in);
                        const prevQtyOut = toInteger(parentStock.qty_out);
                        if ((!existingIns || existingIns.length === 0) && prevQtyIn > 0) {
                            await sbInsert(STOCK_IN_TABLE, {
                                stock_id: stockId,
                                product_name: parentStock.product_name || name,
                                category: parentStock.category || category,
                                qty_in: prevQtyIn,
                                balance: Math.max(0, prevQtyIn - prevQtyOut),
                                cost: 0,
                                status: parentStock.status || 'In Stock'
                            });
                        }
                        if ((!existingOuts || existingOuts.length === 0) && prevQtyOut > 0) {
                            await sbInsert(STOCK_OUT_TABLE, {
                                stock_id: stockId,
                                product_name: parentStock.product_name || name,
                                category: parentStock.category || category,
                                qty_out: prevQtyOut,
                                balance: Math.max(0, prevQtyIn - prevQtyOut),
                                status: parentStock.status || 'In Stock'
                            });
                        }
                    }
                    // If parent already exists — leave it alone. recalcProductStockByStockId
                    // will sum all stock_out rows and update qty_out + status atomically.
                } catch (e) {
                    console.warn('Stock Out sync parent error:', e);
                }
            }

            const res = await sbInsert(STOCK_OUT_TABLE, dbPayload);
            if (res && res.data) insertedId = res.data.id;
            if (res && res.error) {
                console.warn('Stock Out save error:', res.error.message || res.error);
                alert('Failed to save Stock Out to database: ' + (res.error.message || JSON.stringify(res.error)));
                return;
            }
        }

        if (_editingStockOutRow) {
            const prevQtyOut = _editingStockOutRow.cells[3]?.textContent.trim() || '0';
            _editingStockOutRow.cells[0].textContent = stockId;
            _editingStockOutRow.cells[1].textContent = name;
            _editingStockOutRow.cells[2].textContent = category;
            _editingStockOutRow.cells[3].textContent = qtyOut;
            _editingStockOutRow.cells[3].className = 'cell-qty-out';
            _editingStockOutRow.cells[4].textContent = balNum;
            // Use parsed balNum (integer), not raw string 'balance', to compute status correctly
            const editStatus = computeStockStatus(balNum, '');
            _editingStockOutRow.dataset.status = editStatus;
            _editingStockOutRow.cells[5].textContent = now;
            if (insertedId) _editingStockOutRow.dataset.id = insertedId;
            if (soAttach) {
                _editingStockOutRow.cells[6].innerHTML = _buildAttachmentCellHtml(soAttach.base64, soAttach.name);
            }
            logAudit('Edited', 'Stock Out', `${getCurrentUser()} updated Stock Out for "${name}" (ID: ${stockId}) [Qty Out: ${prevQtyOut} -> ${qtyOut}, Balance: ${balance}]`, stockId, name);
            _editingStockOutRow = null;
        } else {
            const attachHtml = _buildAttachmentCellHtml(soAttach?.base64, soAttach?.name);
            const tbody = document.getElementById('stock-out-tbody');
            if (tbody) {
                const tr = document.createElement('tr');
                tr.dataset.id = insertedId || ('so_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5));
                tr.dataset.followupDate = followupDate || '';
                tr.dataset.followupNotes = followupNotes || '';
                const newStatus = computeStockStatus(balNum, '');
                tr.dataset.status = newStatus;
                tr.innerHTML = `
                <td class="cell-muted">${escapeHtml(stockId)}</td>
                <td class="cell-bold">${escapeHtml(name)}</td>
                <td class="cell-muted">${escapeHtml(category)}</td>
                <td class="cell-qty-out">${qtyOut}</td>
                <td>${balNum}</td>
                <td class="cell-muted">${now}</td>
                <td>${attachHtml}</td>
                <td><button class="dots-btn" title="More" onclick="openStockOutMenu(this)"><i class="ph ph-dots-three"></i></button></td>
            `;
                tbody.insertBefore(tr, tbody.firstChild);
            }
            logAudit('Added', 'Stock Out', `${getCurrentUser()} logged Stock Out for "${name}" (ID: ${stockId}) with Qty Out: ${qtyOut}, Balance: ${balNum}`, stockId, name);
        }

        await recalcProductStockByStockId(stockId);
        if (typeof loadStockOutFromDB === 'function') await loadStockOutFromDB();
        saveAllMovementTables();
        updateDashboardStats();
        closeStockOutModal();
        document.getElementById('stock-out-empty')?.classList.add('hidden');
    } finally {
        _savingStockOut = false;
        if (saveBtn) saveBtn.disabled = false;
    }
}
window.saveStockOutRecord = saveStockOutRecord;

function openStockOutMenu(btn) {
    const menu = document.getElementById('stock-out-context-menu');
    if (!menu || !btn) return;
    _soActiveBtn = btn;
    const rect = btn.getBoundingClientRect();
    menu.style.top = (rect.bottom + window.scrollY + 4) + 'px';
    menu.style.left = (rect.left + window.scrollX - menu.offsetWidth + rect.width) + 'px';
    menu.classList.remove('hidden');
    setTimeout(() => document.addEventListener('click', closeStockOutMenuOutside, { once: true }), 10);
}
window.openStockOutMenu = openStockOutMenu;

function closeStockOutMenuOutside(e) {
    const menu = document.getElementById('stock-out-context-menu');
    if (menu && !menu.contains(e.target)) menu.classList.add('hidden');
}
window.closeStockOutMenuOutside = closeStockOutMenuOutside;

async function deleteStockOutRow() {
    if (_soActiveBtn) {
        const row = _soActiveBtn.closest('tr');
        if (row) {
            const dbId = row.dataset.id;
            const sid = row.cells[0]?.textContent.trim();
            const sname = row.cells[1]?.textContent.trim();

            if (!confirm(`Are you sure you want to delete Stock Out record for "${sname}" (ID: ${sid})?`)) {
                document.getElementById('stock-out-context-menu')?.classList.add('hidden');
                return;
            }

            if (typeof sbDelete === 'function') {
                if (dbId) {
                    const { error } = await sbDelete(STOCK_OUT_TABLE, { 'id': `eq.${dbId}` });
                    if (error) console.warn('Stock Out DB delete error:', error);
                } else if (sid && sid !== '' && sid !== '-') {
                    const { error } = await sbDelete(STOCK_OUT_TABLE, { 'stock_id': `eq.${sid}` });
                    if (error) console.warn('Stock Out DB delete error:', error);
                }
            }

            row.remove();
            logAudit('Deleted', 'Stock Out', `${getCurrentUser()} deleted Stock Out entry for "${sname}" (ID: ${sid})`, sid, sname);
            if (sid && sid !== '' && sid !== '-') {
                await recalcProductStockByStockId(sid);
            }
            saveAllMovementTables();
            updateDashboardStats();
            if (typeof loadProductStockFromDB === 'function') await loadProductStockFromDB();
        }
    }
    document.getElementById('stock-out-context-menu')?.classList.add('hidden');
    const rows = document.querySelectorAll('#stock-out-tbody tr');
    if (rows.length === 0) document.getElementById('stock-out-empty')?.classList.remove('hidden');
}
window.deleteStockOutRow = deleteStockOutRow;

function editStockOutRow() {
    document.getElementById('stock-out-context-menu')?.classList.add('hidden');
    if (!_soActiveBtn) return;
    _editingStockOutRow = _soActiveBtn.closest('tr');
    if (!_editingStockOutRow) return;

    const cells = _editingStockOutRow.cells;
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };

    setVal('so-stock-id', cells[0]?.textContent.trim());
    setVal('so-product-name', cells[1]?.textContent.trim());
    setVal('so-category', cells[2]?.textContent.trim());
    setVal('so-qty-out', cells[3]?.textContent.trim());
    setVal('so-balance', cells[4]?.textContent.trim());

    // Store the database row id for use in update
    _editingStockOutRow.dataset.editingId = _editingStockOutRow.dataset.id || '';
    _editingStockOutRow.dataset.originalQtyOut = cells[3]?.textContent.trim() || '0';

    // Preload existing attachment if present (column 6 on stock out)
    const attachCell = cells[6];
    const imgEl = attachCell ? attachCell.querySelector('img') : null;
    const docEl = attachCell ? attachCell.querySelector('.attachment-thumb[data-url]') : null;

    resetModalAttachment('so');
    if (imgEl && imgEl.src) {
        _modalAttachState['so'] = {
            base64: imgEl.src,
            name: imgEl.alt || 'attachment.jpg',
            removed: false
        };
        _renderModalAttachPreview('so', imgEl.src, imgEl.alt || 'attachment.jpg');
    } else if (docEl && docEl.dataset.url) {
        _modalAttachState['so'] = {
            base64: docEl.dataset.url,
            name: docEl.dataset.name || 'attachment.pdf',
            removed: false
        };
        _renderModalAttachPreview('so', docEl.dataset.url, docEl.dataset.name || 'attachment.pdf');
    }

    if (typeof window.populateLinkedProductDropdowns === 'function') {
        window.populateLinkedProductDropdowns();
    }

    const soSelect = document.getElementById('so-linked-product');
    const currentName = cells[1]?.textContent.trim().toLowerCase();
    const currentTag = cells[0]?.textContent.trim().toLowerCase();
    _selectLinkedProductOption(soSelect, currentTag, currentName, 'so-product-name', 'so-category');

    const modal = document.getElementById('stock-out-modal');
    if (modal) {
        const title = modal.querySelector('.modal-header h2');
        if (title) title.textContent = 'Edit Stock Out Record';
        const saveBtn = modal.querySelector('.modal-footer .btn-primary');
        if (saveBtn) saveBtn.textContent = 'Update Record';
        modal.classList.remove('hidden');
    }
    autoCalculateStockOutBalance();
}
window.editStockOutRow = editStockOutRow;


// ======== 7. ADJUSTMENTS MODAL & CONTEXT MENU ========

let _editingAdjustmentRow = null;
let _adjActiveBtn = null;
let _adjDocuments = [];

function parseAdjustmentDocuments(value) {
    if (!value) return [];

    let parsed = value;
    if (typeof value === 'string') {
        try {
            parsed = JSON.parse(value);
        } catch {
            return [{ name: 'Attachment', data: value }];
        }
    }

    const items = Array.isArray(parsed) ? parsed : [parsed];
    return items.map(item => {
        if (typeof item === 'string') return { name: 'Attachment', data: item };
        if (!item || typeof item !== 'object') return null;

        const data = item.data || item.url;
        if (typeof data !== 'string') return null;
        return { name: item.name || 'Attachment', data };
    }).filter(Boolean);
}

function renderAdjustmentDocuments() {
    const list = document.getElementById('adj-documents-list');
    if (!list) return;

    list.replaceChildren();
    _adjDocuments.forEach((doc, index) => {
        const row = document.createElement('div');
        row.style.cssText =
            'display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 10px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:6px;';

        const name = document.createElement('span');
        name.textContent = doc.name;
        name.style.cssText =
            'overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:0.85rem;';

        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'btn-secondary';
        remove.textContent = 'Remove';
        remove.style.cssText = 'flex-shrink:0; padding:4px 8px;';
        remove.addEventListener('click', () => {
            _adjDocuments.splice(index, 1);
            renderAdjustmentDocuments();
        });

        row.append(name, remove);
        list.appendChild(row);
    });
}

function readAdjustmentDocument(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                resolve({ name: file.name, data: reader.result });
            } else {
                reject(new Error(`Could not read ${file.name}.`));
            }
        };
        reader.onerror = () => reject(reader.error || new Error(`Could not read ${file.name}.`));
        reader.readAsDataURL(file);
    });
}

async function handleAdjustmentDocumentsSelected(event) {
    const input = event.target;
    const files = Array.from(input.files || []);

    try {
        for (const file of files) {
            if (_adjDocuments.length >= 5) {
                alert('You can attach up to 5 documents.');
                break;
            }
            if (typeof validateAttachmentFileSize === 'function' &&
                !validateAttachmentFileSize(file)) {
                continue;
            }
            _adjDocuments.push(await readAdjustmentDocument(file));
        }
        renderAdjustmentDocuments();
    } catch (error) {
        console.error('Failed to read adjustment document:', error);
        alert(error.message || 'Could not read the selected document.');
    } finally {
        input.value = '';
    }
}
window.handleAdjustmentDocumentsSelected = handleAdjustmentDocumentsSelected;

function onAdjustmentProductSelect(sel) {
    window.onLinkedProductSelect(sel, 'adj-stock-id', 'adj-product-name', 'adj-category');
    const readOnly = !!sel?.value;
    ['adj-product-name', 'adj-category'].forEach(id => {
        const field = document.getElementById(id);
        if (field) {
            field.readOnly = readOnly;
            field.style.backgroundColor = readOnly ? '#f1f5f9' : '';
            field.style.cursor = readOnly ? 'not-allowed' : '';
        }
    });
}
window.onAdjustmentProductSelect = onAdjustmentProductSelect;

function openAdjustmentModal() {
    _editingAdjustmentRow = null;
    closeAdjustmentModal();
    if (typeof window.populateLinkedProductDropdowns === 'function') window.populateLinkedProductDropdowns();
    const modal = document.getElementById('adj-modal');
    if (modal) {
        modal.classList.remove('hidden');
        const title = modal.querySelector('.modal-header h2');
        if (title) title.textContent = 'Add Stock Adjustment';
        const btn = modal.querySelector('.modal-footer .btn-primary');
        if (btn) btn.textContent = 'Save Record';
    }
}
window.openAdjustmentModal = openAdjustmentModal;

function closeAdjustmentModal() {
    _editingAdjustmentRow = null;
    resetModalAttachment('adj');
    _adjDocuments = [];
    renderAdjustmentDocuments();
    const modal = document.getElementById('adj-modal');
    if (modal) {
        modal.classList.add('hidden');
        const title = modal.querySelector('.modal-header h2');
        if (title) title.textContent = 'Add Stock Adjustment';
        const btn = modal.querySelector('.modal-footer .btn-primary');
        if (btn) btn.textContent = 'Save Record';
    }
    ['adj-stock-id', 'adj-product-name', 'adj-category', 'adj-new-qty', 'adj-reason', 'adj-linked-product', 'adj-followup-date', 'adj-followup-notes'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    const idEl = document.getElementById('adj-stock-id');
    const nameEl = document.getElementById('adj-product-name');
    const catEl = document.getElementById('adj-category');
    if (idEl) { idEl.readOnly = false; idEl.style.backgroundColor = ''; idEl.style.cursor = ''; }
    if (nameEl) { nameEl.readOnly = false; nameEl.style.backgroundColor = ''; nameEl.style.cursor = ''; }
    if (catEl) { catEl.readOnly = false; catEl.style.backgroundColor = ''; catEl.style.cursor = ''; }
}
window.closeAdjustmentModal = closeAdjustmentModal;

function closeAdjustmentModalOnOverlay(e) {
    if (e.target === document.getElementById('adj-modal')) closeAdjustmentModal();
}
window.closeAdjustmentModalOnOverlay = closeAdjustmentModalOnOverlay;

async function saveAdjustmentRecord() {
    const stockId = getElementValue('adj-stock-id');
    const name = getElementValue('adj-product-name');
    const category = getElementValue('adj-category');
    const newQty = Math.max(0, toInteger(document.getElementById('adj-new-qty')?.value));
    const reason = document.getElementById('adj-reason')?.value || document.getElementById('adj-followup-notes')?.value.trim() || 'Correction';
    const followupDate = document.getElementById('adj-followup-date')?.value || null;
    const followupNotes = document.getElementById('adj-followup-notes')?.value.trim() || null;
    const linkedProductId = _parseLinkedProductId(document.getElementById('adj-linked-product')?.value);

    if (window._savingAdj) return;
    if (!stockId || !name || !category) {
        alert('Please fill in Stock ID, Product Name, and Category.');
        return;
    }
    window._savingAdj = true;
    const saveBtn = document.querySelector('#adj-modal .modal-footer .btn-primary');
    const originalBtnText = saveBtn?.textContent || 'Save Record';
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';
    }
    try {

        const now = new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
        let oldQty = 0;
        const wasEditing = !!_editingAdjustmentRow;

        let insertedId = null;
        const attachmentPayload = _adjDocuments.length
            ? JSON.stringify(_adjDocuments)
            : null;

        // old_qty resolved below (after DB fetch for insert path, from cell for edit path)
        // It is added to adjDbPayload before inserting/updating so reloads show correct Diff.
        let adjDbPayload = {
            stock_id: stockId,
            product_name: name,
            category: category,
            new_qty: newQty,
            reason: reason,
            attachment_id: attachmentPayload,
            followup_date: followupDate,
            followup_notes: followupNotes,
            product_id: linkedProductId || null
            // old_qty is set below before insert/update
        };

        if (!wasEditing && typeof sbInsert === 'function') {
            let parentStock = null;
            if (typeof sbSelectAll === 'function') {
                try {
                    const { data: psRows } = _requireDbSuccess(
                        await sbSelectAll(PRODUCT_STOCK_TABLE, { 'stock_id': `eq.${stockId}` }),
                        'Failed to read Product Stock'
                    );
                    if (!psRows || psRows.length === 0) {
                        const newStatus = computeStockStatus(newQty, '');
                        const { error: parentErr } = await sbInsert(PRODUCT_STOCK_TABLE, {
                            stock_id: stockId,
                            product_name: name,
                            category: category,
                            qty_in: newQty,
                            qty_out: 0,
                            status: newStatus,
                            attachment_id: null,
                            product_id: linkedProductId || null
                        });
                        if (parentErr) {
                            if (String(parentErr.message || '').includes('duplicate') || parentErr.code === '23505') {
                                const { data: retryRows } = _requireDbSuccess(
                                    await sbSelectAll(PRODUCT_STOCK_TABLE, { 'stock_id': `eq.${stockId}` }),
                                    'Failed to re-read Product Stock after duplicate detection'
                                );
                                parentStock = retryRows && retryRows[0] ? retryRows[0] : null;
                                if (parentStock) {
                                    _requireDbSuccess(
                                        await sbUpdate(PRODUCT_STOCK_TABLE, { 'id': `eq.${parentStock.id}` }, { qty_in: newQty + (parseInt(parentStock.qty_out) || 0), status: computeStockStatus(newQty, parentStock.status || ''), product_id: linkedProductId || undefined }),
                                        'Failed to update Product Stock'
                                    );
                                }
                            } else {
                                throw new Error('Failed to link this record to Product Stock: ' + (parentErr.message || JSON.stringify(parentErr)));
                            }
                        }
                    } else {
                        parentStock = psRows[0];
                        // dedup: keep first, delete rest
                        if (psRows.length > 1) {
                            for (let k = 1; k < psRows.length; k++) {
                                _requireDbSuccess(
                                    await sbDelete(PRODUCT_STOCK_TABLE, { 'id': `eq.${psRows[k].id}` }),
                                    'Failed to remove duplicate Product Stock record'
                                );
                            }
                        }
                        const updStatus = computeStockStatus(newQty, parentStock.status || '');
                        _requireDbSuccess(
                            await sbUpdate(PRODUCT_STOCK_TABLE, { 'id': `eq.${parentStock.id}` }, { qty_in: newQty + (parseInt(parentStock.qty_out) || 0), status: updStatus, product_id: linkedProductId || undefined }),
                            'Failed to update Product Stock'
                        );
                    }
                } catch (e) {
                    throw new Error(`Failed to prepare Product Stock: ${e.message || e}`);
                }
            }

            if (parentStock) {
                oldQty = Math.max(0, (parseInt(parentStock.qty_in) || 0) - (parseInt(parentStock.qty_out) || 0));
            } else {
                const domStockRow = Array.from(document.querySelectorAll('#stock-tbody tr')).find(r => r.cells[0]?.textContent.trim().toLowerCase() === stockId.toLowerCase());
                if (domStockRow) {
                    oldQty = parseInt(domStockRow.cells[3]?.textContent.trim(), 10) || 0;
                }
            }

            // Store old_qty in payload before inserting/updating so reloads show correct Diff
            adjDbPayload.old_qty = oldQty;

            // New adjustment: ALWAYS insert a new record
            const res = await sbInsert(ADJUSTMENTS_TABLE, adjDbPayload);
            if (res && res.data) insertedId = res.data.id;
            if (res?.error) {
                alert('Failed to save the adjustment to the database: ' + (res.error.message || JSON.stringify(res.error)));
                return;
            }

            // Fetch live sum of all stock_out rows so adjustedQtyIn is accurate
            // (parentStock.qty_out may be stale — never trust denormalized field for arithmetic)
            let existingStatus = '';
            let liveQtyOut = 0;
            if (typeof sbSelectAll === 'function') {
                try {
                    const { data: outRows } = await sbSelectAll(STOCK_OUT_TABLE, { 'stock_id': `eq.${stockId}` });
                    liveQtyOut = (outRows || []).reduce((s, r) => s + (parseInt(r.qty_out) || 0), 0);
                } catch (e) { liveQtyOut = parentStock ? (parseInt(parentStock.qty_out) || 0) : 0; }
            } else {
                liveQtyOut = parentStock ? (parseInt(parentStock.qty_out) || 0) : 0;
            }
            if (typeof sbSelect === 'function') {
                const statusResult = _requireDbSuccess(
                    await sbSelect(PRODUCT_STOCK_TABLE, { 'stock_id': `eq.${stockId}` }),
                    'Failed to read Product Stock status'
                );
                if (statusResult.data) existingStatus = statusResult.data.status || '';
            }
            const adjStatus = computeStockStatus(newQty, existingStatus);
            // adjustedQtyIn = adjustment target balance + all out = correct total received
            const adjustedQtyIn = newQty + liveQtyOut;
            const ignoreNoMatch = r => (r?.error?.code === 'NO_MATCH') ? { error: null, data: [] } : r;
            _requireDbSuccess(
                await sbUpdate(PRODUCT_STOCK_TABLE, { 'stock_id': `eq.${stockId}` }, { qty_in: adjustedQtyIn, qty_out: liveQtyOut, status: adjStatus }),
                'Failed to update Product Stock'
            );
            _requireDbSuccess(
                ignoreNoMatch(await sbUpdate(window.PRODUCTS_TABLE, { 'client_tag_number': `eq.${stockId}` }, { status: adjStatus })),
                'Failed to update Products status'
            );
            _requireDbSuccess(
                ignoreNoMatch(await sbUpdate(STOCK_IN_TABLE, { 'stock_id': `eq.${stockId}` }, { status: adjStatus })),
                'Failed to update Stock In status'
            );
            _requireDbSuccess(
                ignoreNoMatch(await sbUpdate(STOCK_OUT_TABLE, { 'stock_id': `eq.${stockId}` }, { status: adjStatus })),
                'Failed to update Stock Out status'
            );
            if (window._stockBalanceMap) window._stockBalanceMap[stockId.toLowerCase()] = newQty;
        } else if (wasEditing && typeof sbUpdate === 'function') {
            // FIX Bug 3: capture old_qty from current cell before updating
            const editOldQty = parseInt(_editingAdjustmentRow.cells[3]?.textContent.trim()) || 0;
            adjDbPayload.old_qty = editOldQty;

            const rawDbId = _editingAdjustmentRow?.dataset?.editingId || _editingAdjustmentRow?.dataset?.id || '';
            const dbId = (rawDbId && rawDbId !== 'undefined' && rawDbId !== 'null') ? rawDbId : '';
            _requireDbSuccess(
                dbId
                    ? await sbUpdate(ADJUSTMENTS_TABLE, { 'id': `eq.${dbId}` }, adjDbPayload)
                    : await sbUpdate(ADJUSTMENTS_TABLE, { 'stock_id': `eq.${stockId}` }, adjDbPayload),
                'Failed to save your changes to the database'
            );

            // Fetch existing status to preserve manual statuses
            let existingStatus = '';
            if (typeof sbSelect === 'function') {
                const statusResult = _requireDbSuccess(
                    await sbSelect(PRODUCT_STOCK_TABLE, { 'stock_id': `eq.${stockId}` }),
                    'Failed to read Product Stock status'
                );
                if (statusResult.data) existingStatus = statusResult.data.status || '';
            }
            const editStatus = computeStockStatus(newQty, existingStatus);
            let curQtyOut = 0;
            if (typeof sbSelect === 'function') {
                const stockResult = _requireDbSuccess(
                    await sbSelect(PRODUCT_STOCK_TABLE, { 'stock_id': `eq.${stockId}` }),
                    'Failed to read Product Stock quantity'
                );
                if (stockResult.data) curQtyOut = parseInt(stockResult.data.qty_out) || 0;
            }
            const editQtyIn = newQty + curQtyOut;
            const ignoreNoMatchEdit = r => (r?.error?.code === 'NO_MATCH') ? { error: null, data: [] } : r;
            _requireDbSuccess(
                ignoreNoMatchEdit(await sbUpdate(PRODUCT_STOCK_TABLE, { 'stock_id': `eq.${stockId}` }, { qty_in: editQtyIn, status: editStatus, product_id: linkedProductId || undefined })),
                'Failed to update Product Stock'
            );
            _requireDbSuccess(
                ignoreNoMatchEdit(await sbUpdate(window.PRODUCTS_TABLE, { 'client_tag_number': `eq.${stockId}` }, { status: editStatus })),
                'Failed to update Products status'
            );
            _requireDbSuccess(
                ignoreNoMatchEdit(await sbUpdate(STOCK_IN_TABLE, { 'stock_id': `eq.${stockId}` }, { status: editStatus })),
                'Failed to update Stock In status'
            );
            _requireDbSuccess(
                ignoreNoMatchEdit(await sbUpdate(STOCK_OUT_TABLE, { 'stock_id': `eq.${stockId}` }, { status: editStatus })),
                'Failed to update Stock Out status'
            );
            if (window._stockBalanceMap) window._stockBalanceMap[stockId.toLowerCase()] = newQty;
        }

        // Update live DOM rows for stock out if present
        document.querySelectorAll('#stock-out-tbody tr').forEach(r => {
            if (r.cells[0]?.textContent.trim().toLowerCase() === stockId.toLowerCase()) {
                if (r.cells[4]) r.cells[4].textContent = newQty;
            }
        });

        // FIX Bug 1: remove manual DOM insert â€” reload from DB as single source of truth.
        // This prevents the double-row that occurred when loadAdjustmentsFromDB() was
        // triggered again (by tab switch or loadProductStockFromDB) right after manual insert.
        if (_editingAdjustmentRow) {
            const editOldQty = parseInt(_editingAdjustmentRow.cells[3]?.textContent.trim()) || 0;
            const diff = newQty - editOldQty;
            const diffStr = (diff >= 0 ? '+' : '') + diff;
            logAudit('Edited', 'Adjustments', `${getCurrentUser()} updated Adjustment for "${name}" (ID: ${stockId}) [New Qty: ${newQty}, Diff: ${diffStr}, Reason: ${reason}]`, stockId, name);
            _editingAdjustmentRow = null;
        } else {
            const diff = newQty - oldQty;
            const diffStr = (diff >= 0 ? '+' : '') + diff;
            logAudit('Added', 'Adjustments', `${getCurrentUser()} logged Adjustment for "${name}" (ID: ${stockId}) [New Qty: ${newQty}, Diff: ${diffStr}, Reason: ${reason}]`, stockId, name);
        }

        updateDashboardStats();
        // Recalculate and sync status/balance across all tables (preserves manual statuses)
        await recalcProductStockByStockId(stockId, '', { throwOnError: true });
        // Refresh visible tables together instead of waiting through four sequential requests.
        await Promise.all([
            typeof loadAdjustmentsFromDB === 'function' ? loadAdjustmentsFromDB() : Promise.resolve(),
            typeof loadProductStockFromDB === 'function' ? loadProductStockFromDB() : Promise.resolve(),
            typeof loadStockInFromDB === 'function' ? loadStockInFromDB() : Promise.resolve(),
            typeof loadStockOutFromDB === 'function' ? loadStockOutFromDB() : Promise.resolve()
        ]);
    } catch (e) {
        const message = e?.message || String(e);
        console.error('saveAdjustmentRecord error:', e);
        alert(`Adjustment save failed or only partially completed.\n\n${message}\n\nPlease refresh the data before trying again.`);
    } finally {
        window._savingAdj = false;
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = originalBtnText;
        }
        closeAdjustmentModal();
    }
}
window.saveAdjustmentRecord = saveAdjustmentRecord;

function openAdjMenu(btn) {
    const menu = document.getElementById('adj-context-menu');
    if (!menu || !btn) return;
    _adjActiveBtn = btn;
    const rect = btn.getBoundingClientRect();
    menu.classList.remove('hidden');
    menu.style.top = (rect.bottom + window.scrollY + 4) + 'px';
    menu.style.left = Math.max(8, rect.left + window.scrollX - menu.offsetWidth + rect.width) + 'px';
    setTimeout(() => document.addEventListener('click', closeAdjMenuOutside, { once: true }), 10);
}
window.openAdjMenu = openAdjMenu;

function closeAdjMenuOutside(e) {
    const menu = document.getElementById('adj-context-menu');
    if (menu && !menu.contains(e.target)) menu.classList.add('hidden');
}
window.closeAdjMenuOutside = closeAdjMenuOutside;

async function deleteAdjustmentRow() {
    if (_adjActiveBtn) {
        const row = _adjActiveBtn.closest('tr');
        if (row) {
            const dbId = row.dataset.id;
            const sid = row.cells[0]?.textContent.trim();
            const sname = row.cells[1]?.textContent.trim();

            if (!confirm(`Are you sure you want to delete Adjustment record for "${sname}" (ID: ${sid})?`)) {
                document.getElementById('adj-context-menu')?.classList.add('hidden');
                return;
            }

            if (typeof sbDelete === 'function') {
                if (dbId) {
                    const { error } = await sbDelete(ADJUSTMENTS_TABLE, { 'id': `eq.${dbId}` });
                    if (error) console.warn('Adjustment DB delete error:', error);
                } else if (sid && sid !== '' && sid !== '-') {
                    const { error } = await sbDelete(ADJUSTMENTS_TABLE, { 'stock_id': `eq.${sid}` });
                    if (error) console.warn('Adjustment DB delete error:', error);
                }
            }

            row.remove();
            logAudit('Deleted', 'Adjustments', `${getCurrentUser()} deleted Adjustment entry for "${sname}" (ID: ${sid})`, sid, sname);
            if (sid && sid !== '' && sid !== '-') {
                await recalcProductStockByStockId(sid);
            }
            saveAllMovementTables();
            updateDashboardStats();
            if (typeof loadProductStockFromDB === 'function') await loadProductStockFromDB();
        }
    }
    document.getElementById('adj-context-menu')?.classList.add('hidden');
    const rows = document.querySelectorAll('#adj-tbody tr');
    if (rows.length === 0) document.getElementById('adj-empty')?.classList.remove('hidden');
}
window.deleteAdjustmentRow = deleteAdjustmentRow;

function editAdjustmentRow() {
    document.getElementById('adj-context-menu')?.classList.add('hidden');
    if (!_adjActiveBtn) return;
    _editingAdjustmentRow = _adjActiveBtn.closest('tr');
    if (!_editingAdjustmentRow) return;

    const cells = _editingAdjustmentRow.cells;
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };

    setVal('adj-stock-id', cells[0]?.textContent.trim());
    setVal('adj-product-name', cells[1]?.textContent.trim());
    setVal('adj-category', cells[2]?.textContent.trim());
    setVal('adj-new-qty', cells[4]?.textContent.trim());
    setVal('adj-reason', _editingAdjustmentRow.dataset.reason || 'Correction');
    setVal('adj-followup-date', _editingAdjustmentRow.dataset.followupDate || '');
    setVal('adj-followup-notes', _editingAdjustmentRow.dataset.followupNotes || '');

    // Store the database row id for use in update
    const rawId = _editingAdjustmentRow.dataset.id || '';
    _editingAdjustmentRow.dataset.editingId = (rawId && rawId !== 'undefined' && rawId !== 'null') ? rawId : '';

    // Lock identity fields while editing an adjustment record
    ['adj-stock-id', 'adj-product-name', 'adj-category'].forEach(fid => {
        const el = document.getElementById(fid);
        if (el) {
            el.readOnly = true;
            el.style.backgroundColor = '#f1f5f9';
            el.style.cursor = 'not-allowed';
        }
    });

    resetModalAttachment('adj');
    _adjDocuments = parseAdjustmentDocuments(_editingAdjustmentRow.dataset.attachments);
    renderAdjustmentDocuments();

    if (typeof window.populateLinkedProductDropdowns === 'function') {
        window.populateLinkedProductDropdowns();
    }

    const adjSelect = document.getElementById('adj-linked-product');
    const currentName = cells[1]?.textContent.trim().toLowerCase();
    const currentTag = cells[0]?.textContent.trim().toLowerCase();
    _selectLinkedProductOption(adjSelect, currentTag, currentName, 'adj-product-name', 'adj-category');

    const modal = document.getElementById('adj-modal');
    if (modal) {
        const title = modal.querySelector('.modal-header h2');
        if (title) title.textContent = 'Edit Stock Adjustment';
        const saveBtn = modal.querySelector('.modal-footer .btn-primary');
        if (saveBtn) saveBtn.textContent = 'Update Record';
        modal.classList.remove('hidden');
    }
}
window.editAdjustmentRow = editAdjustmentRow;



// ======== 8. CONTEXT MENUS & ROW ACTIONS (PRODUCT STOCK) ========

let _stkActiveBtn = null;

function openStockMenu(btn) {
    const menu = document.getElementById('stock-context-menu');
    if (!menu || !btn) return;
    _stkActiveBtn = btn;
    const rect = btn.getBoundingClientRect();
    menu.style.top = (rect.bottom + window.scrollY + 4) + 'px';
    menu.style.left = (rect.left + window.scrollX - menu.offsetWidth + rect.width) + 'px';
    menu.classList.remove('hidden');
    setTimeout(() => document.addEventListener('click', closeStockMenuOutside, { once: true }), 10);
}
window.openStockMenu = openStockMenu;

function closeStockMenuOutside(e) {
    const menu = document.getElementById('stock-context-menu');
    if (menu && !menu.contains(e.target)) menu.classList.add('hidden');
}
window.closeStockMenuOutside = closeStockMenuOutside;

function editStockRow() {
    document.getElementById('stock-context-menu')?.classList.add('hidden');
    if (!_stkActiveBtn) return;
    const row = _stkActiveBtn.closest('tr');
    if (!row) return;
    window._editingStockRecordRow = row;
    const cells = row.cells;
    const stockId = cells[0]?.textContent.trim() || '';
    const productName = cells[1]?.textContent.trim() || '';
    const company = cells[2]?.textContent.trim() || '';
    const qtyIn = parseInt(cells[3]?.textContent.replace(/,/g, '').trim(), 10) || 0;
    const qtyOut = parseInt(cells[4]?.textContent.replace(/,/g, '').trim(), 10) || 0;
    const balance = parseInt(cells[5]?.textContent.replace(/,/g, '').trim(), 10) || 0;
    const badge = cells[7]?.querySelector('.badge');
    const status = badge ? badge.textContent.trim() : (cells[7]?.textContent.trim() || 'In Stock');
    const modal = document.getElementById('add-record-modal');
    if (modal) {
        modal.querySelector('.modal-header h2').textContent = 'Edit Stock Record';
        const saveBtn = modal.querySelector('.modal-footer .btn-primary');
        if (saveBtn) saveBtn.textContent = 'Update Record';
        _setStockRecordModalLocked(true);
        document.getElementById('modal-stock-id').value = stockId;
        document.getElementById('modal-product-name').value = productName;
        document.getElementById('modal-company').value = company;
        document.getElementById('modal-qty-in').value = qtyIn;
        document.getElementById('modal-qty-out').value = qtyOut;
        document.getElementById('modal-balance').value = balance;
        const sel = document.getElementById('modal-status');
        if (sel) sel.value = status;
        modal.classList.remove('hidden');
    }
}
window.editStockRow = editStockRow;

async function deleteStockRow() {
    if (_stkActiveBtn) {
        const row = _stkActiveBtn.closest('tr');
        if (row) {
            const dbId = row.dataset.id;
            const sid = row.cells[0]?.textContent.trim();
            const sname = row.cells[1]?.textContent.trim();

            if (!confirm(`Are you sure you want to delete Product Stock record for "${sname}" (ID: ${sid})?`)) {
                document.getElementById('stock-context-menu')?.classList.add('hidden');
                return;
            }

            if (typeof sbDelete === 'function') {
                const targetId = (sid && sid !== '' && sid !== '-') ? sid : dbId;
                if (targetId) {
                    try { await sbDelete(STOCK_IN_TABLE, { 'stock_id': `eq.${targetId}` }); } catch (e) { }
                    try { await sbDelete(STOCK_OUT_TABLE, { 'stock_id': `eq.${targetId}` }); } catch (e) { }
                    try { await sbDelete(ADJUSTMENTS_TABLE, { 'stock_id': `eq.${targetId}` }); } catch (e) { }
                    const { error } = await sbDelete(PRODUCT_STOCK_TABLE, { 'stock_id': `eq.${targetId}` });
                    if (error) {
                        console.warn('Product Stock DB delete error:', error);
                        alert('Failed to delete Stock Record from database: ' + (error.message || JSON.stringify(error)));
                        return;
                    }
                }
            }

            row.remove();
            logAudit('Deleted', 'Stock Record', `${getCurrentUser()} deleted Stock Record for "${sname}" (ID: ${sid})`, sid, sname);
            saveAllMovementTables();
            updateDashboardStats();
            if (typeof window.loadProductsFromDB === 'function') window.loadProductsFromDB();
            if (typeof window.populateLinkedProductDropdowns === 'function') window.populateLinkedProductDropdowns(true);
        }
    }
    document.getElementById('stock-context-menu')?.classList.add('hidden');
    const rows = document.querySelectorAll('#stock-tbody tr');
    if (rows.length === 0) document.getElementById('stock-empty')?.classList.remove('hidden');
}
window.deleteStockRow = deleteStockRow;


// ======== 9. FILTERS ACROSS PAGES WITH SMART NORMALIZED MATCHING ========

function normalizeProductString(str) {
    return (str || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}
window.normalizeProductString = normalizeProductString;

function levenshteinDistance(s1, s2) {
    if (s1 === s2) return 0;
    if (!s1.length) return s2.length;
    if (!s2.length) return s1.length;
    const v0 = new Array(s2.length + 1);
    const v1 = new Array(s2.length + 1);
    for (let i = 0; i <= s2.length; i++) v0[i] = i;
    for (let i = 0; i < s1.length; i++) {
        v1[0] = i + 1;
        for (let j = 0; j < s2.length; j++) {
            const cost = s1[i] === s2[j] ? 0 : 1;
            v1[j + 1] = Math.min(v1[j] + 1, v0[j + 1] + 1, v0[j] + cost);
        }
        for (let j = 0; j <= s2.length; j++) v0[j] = v1[j];
    }
    return v1[s2.length];
}

function isSimilarWord(w1, w2) {
    if (w1 === w2) return true;
    if (w1.length < 3 || w2.length < 3) return w1 === w2;
    const dist = levenshteinDistance(w1, w2);
    if (dist <= 2 && Math.abs(w1.length - w2.length) <= 1) return true;
    const maxLen = Math.max(w1.length, w2.length);
    return (dist / maxLen) <= 0.25;
}

function isSimilarProductName(name1, name2) {
    if (!name1 || !name2) return false;
    const n1 = normalizeProductString(name1);
    const n2 = normalizeProductString(name2);
    if (n1 === n2) return true;
    if (n1.includes(n2) || n2.includes(n1)) return true;

    const tokens1 = n1.split(' ').filter(t => t.length > 1);
    const tokens2 = n2.split(' ').filter(t => t.length > 1);
    if (!tokens1.length || !tokens2.length) return false;

    let matched = 0;
    tokens1.forEach(t1 => {
        if (tokens2.some(t2 => isSimilarWord(t1, t2))) matched++;
    });
    return (matched / Math.min(tokens1.length, tokens2.length)) >= 0.7;
}
window.isSimilarProductName = isSimilarProductName;

function parseDateToYMD(raw) {
    if (!raw) return null;
    const str = String(raw).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
        return str.slice(0, 10);
    }
    const dt = new Date(str);
    if (!isNaN(dt.getTime())) {
        const y = dt.getFullYear();
        const m = String(dt.getMonth() + 1).padStart(2, '0');
        const d = String(dt.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    return null;
}
window.parseDateToYMD = parseDateToYMD;

function clearProductsDateFilter() {
    const fromEl = document.getElementById('products-from-date');
    const toEl = document.getElementById('products-to-date');
    if (fromEl) fromEl.value = '';
    if (toEl) toEl.value = '';
    filterProducts();
}
window.clearProductsDateFilter = clearProductsDateFilter;

function clearStockDateFilter() {
    const fromEl = document.getElementById('stock-from-date');
    const toEl = document.getElementById('stock-to-date');
    if (fromEl) fromEl.value = '';
    if (toEl) toEl.value = '';
    filterStock();
}
window.clearStockDateFilter = clearStockDateFilter;

function filterProducts() {
    const search = (document.getElementById('products-search')?.value || '').toLowerCase().trim();
    const prodName = document.getElementById('products-name-filter')?.value || '';
    const category = document.getElementById('products-category-filter')?.value || '';
    const status = document.getElementById('products-status-filter')?.value || '';
    const fromDate = document.getElementById('products-from-date')?.value || '';
    const toDate = document.getElementById('products-to-date')?.value || '';
    const rowLimit = parseInt(document.getElementById('products-row-filter')?.value, 10) || 0;
    const rows = document.querySelectorAll('#products-tbody tr');
    let visible = 0;
    rows.forEach(row => {
        const text = row.textContent.toLowerCase();
        const name = row._productData?.item_name || row.cells[3]?.textContent.trim() || 'Item';
        const cat = row._productData?.category || row.cells[4]?.textContent.trim() || 'General';
        const rowStatus = row._productData?.status || row.cells[11]?.textContent.trim() || '';
        const matchSearch = !search || text.includes(search) || isSimilarProductName(name, search);
        const matchName = !prodName || isSimilarProductName(name, prodName);
        const matchCat = !category || cat.toLowerCase() === category.toLowerCase();
        const matchStatus = !status || rowStatus.toLowerCase() === status.toLowerCase();

        let matchDate = true;
        if (fromDate || toDate) {
            let dStr = row.dataset.dateReceived || row._productData?.date_received || row.dataset.createdAt || row._productData?.created_at;
            if (!dStr) {
                const cellText = row.cells[8]?.textContent.trim();
                if (cellText && cellText !== 'â€”' && cellText !== '-') {
                    dStr = cellText;
                }
            }
            const rowDate = parseDateToYMD(dStr);
            if (rowDate) {
                if (fromDate && rowDate < fromDate) matchDate = false;
                if (toDate && rowDate > toDate) matchDate = false;
            } else {
                matchDate = false;
            }
        }

        if (matchSearch && matchName && matchCat && matchStatus && matchDate) {
            // Row limit dropdown ("All Rows" / 10 / 25 / 50 / 100)
            if (rowLimit > 0 && visible >= rowLimit) { row.style.display = 'none'; return; }
            // Click-a-cell row filter (set on the Products page)
            const rowFilter = window._productsRowFilter;
            if (rowFilter) {
                const td = row.cells[rowFilter.col];
                const cellVal = (rowFilter.col === 11 ? td?.querySelector('.badge')?.textContent : td?.textContent)?.trim() || '';
                if (cellVal.toLowerCase() !== String(rowFilter.value).toLowerCase()) { row.style.display = 'none'; return; }
            }
            row.style.display = ''; visible++;
        }
        else row.style.display = 'none';
    });
    document.getElementById('products-empty')?.classList.toggle('hidden', visible > 0);
}
window.filterProducts = filterProducts;

function filterStock() {
    const search =
        (document.getElementById('stock-search')?.value || '').toLowerCase().trim();
    const prodName = document.getElementById('stock-name-filter')?.value || '';
    const category = document.getElementById('stock-category-filter')?.value || '';
    const status = document.getElementById('stock-status-filter')?.value || '';
    const fromDate = document.getElementById('stock-from-date')?.value || '';
    const toDate = document.getElementById('stock-to-date')?.value || '';
    const rowLimit = parseInt(document.getElementById('stock-row-filter')?.value, 10) || 0;
    const rows = document.querySelectorAll('#stock-tbody tr');
    let visible = 0;

    rows.forEach(row => {
        const id = row.cells[0]?.textContent.toLowerCase().trim() || '';
        const name = row.cells[1]?.textContent.trim() || 'Item';
        const cat = row.cells[2]?.textContent.trim() || 'General';
        const rowStatus = row.cells[7]?.textContent.trim() || '';
        const matchSearch = !search || id.includes(search) || isSimilarProductName(name, search) || name.toLowerCase().includes(search);
        const matchName = !prodName || isSimilarProductName(name, prodName);
        const matchCat = !category || cat.toLowerCase() === category.toLowerCase();
        const matchStatus = !status || rowStatus.toLowerCase() === status.toLowerCase();

        let matchDate = true;
        if (fromDate || toDate) {
            let dStr = row.dataset.updatedAt || row.dataset.createdAt || row._stockData?.updated_at || row._stockData?.created_at;
            if (!dStr) {
                const cellText = row.cells[9]?.textContent.trim() || "";
                if (cellText !== "" && cellText !== "â€”" && cellText !== "-") {
                    dStr = cellText;
                }
            }
            const rowDate = parseDateToYMD(dStr);
            if (rowDate) {
                if (fromDate && rowDate < fromDate) matchDate = false;
                if (toDate && rowDate > toDate) matchDate = false;
            } else {
                matchDate = false;
            }
        }


        if (matchSearch && macthNAme && matchCat && matchStatus && matchDate) {
            if (rowLimit > 0 && visible >= rowLimit) {

                row.style.display = 'none';
            } else {
                row.style.display = '';
                visible++;
            }
        } else {
            row.style.display = 'none';
        }
    });
    document.getElementById('stock-empty')?.classList.toggle('hidden', visible > 0);
}
window.filterStock = filterStock;






function clearStockInDateFilter() {
    const fromEl = document.getElementById('stock-in-from-date');
    const toEl = document.getElementById('stock-in-to-date');
    if (fromEl) fromEl.value = '';
    if (toEl) toEl.value = '';
    filterStockIn();

}
window.clearStockInDateFilter = clearStockInDateFilter;

function clearStockOutDateFilter() {
    const fromEl = document.getElementById('stock-out-from-date');
    const toEl = document.getElementById('stock-out-to-date');
    if (fromEl) fromEl.value = '';
    if (toEl) toEl.value = '';
    filterStockOut();
}
window.clearStockOutDateFilter = clearStockOutDateFilter;

function filterStockIn() {
    const search = (document.getElementById('stock-in-search')?.value || '').toLowerCase().trim();
    const prodName = document.getElementById('stock-in-name-filter')?.value || '';
    const category = document.getElementById('stock-in-category-filter')?.value || '';
    const fromDate = document.getElementById('stock-in-from-date')?.value || '';
    const toDate = document.getElementById('stock-in-to-date')?.value || '';
    const rows = document.querySelectorAll('#stock-in-tbody tr');
    let visible = 0;
    rows.forEach(row => {
        const id = row.cells[0]?.textContent.toLowerCase().trim() || '';
        const name = row.cells[1]?.textContent.trim() || 'Item';
        const cat = row.cells[2]?.textContent.trim() || 'General';
        const matchSearch = !search || id.includes(search) || isSimilarProductName(name, search) || name.toLowerCase().includes(search);
        const matchName = !prodName || isSimilarProductName(name, prodName);
        const matchCat = !category || cat.toLowerCase() === category.toLowerCase();
        let matchDate = true;
        if (fromDate || toDate) {
            const dateStr = row.dataset.createdAt || row.dataset.followupDate || '';
            if (dateStr) {
                const d = parseDateToYMD(dateStr);
                if (d) {
                    if (fromDate && d < fromDate) matchDate = false;
                    if (toDate && d > toDate) matchDate = false;
                } else {
                    matchDate = false;
                }
            }
        }
        if (matchSearch && matchName && matchCat && matchDate) {
            row.style.display = '';
            visible++;
        } else {
            row.style.display = 'none';
        }
    });
    document.getElementById('stock-in-empty')?.classList.toggle('hidden', visible > 0);
}
window.filterStockIn = filterStockIn;


function filterStockOut() {
    const search = (document.getElementById('stock-out-search')?.value || '').toLowerCase().trim();
    const prodName = document.getElementById('stock-out-name-filter')?.value || '';
    const category = document.getElementById('stock-out-category-filter')?.value || '';
    const fromDate = document.getElementById('stock-out-from-date')?.value || '';
    const toDate = document.getElementById('stock-out-to-date')?.value || '';

    const rows = document.querySelectorAll('#stock-out-tbody tr');
    let visible = 0;
    rows.forEach(row => {
        const id = row.cells[0]?.textContent.toLowerCase().trim() || '';
        const name = row.cells[1]?.textContent.trim() || 'Item';
        const cat = row.cells[2]?.textContent.trim() || 'General';
        const matchSearch = !search || id.includes(search) || isSimilarProductName(name, search) || name.toLowerCase().includes(search);
        const matchName = !prodName || isSimilarProductName(name, prodName);
        const matchCat = !category || cat.toLowerCase() === category.toLowerCase();

        let matchDate = true;
        if (fromDate || toDate) {
            const dateStr = row.dataset.createdAt || row.cells[5]?.textContent.trim() || '';
            if (dateStr) {
                const d = parseDateToYMD(dateStr);
                if (d) {
                    if (fromDate && d < fromDate) matchDate = false;
                    if (toDate && d > toDate) matchDate = false;
                } else {
                    matchDate = false;
                }
            }
        }

        if (matchSearch && matchName && matchCat && matchDate) { row.style.display = ''; visible++; }
        else row.style.display = 'none';
    });
    document.getElementById('stock-out-empty')?.classList.toggle('hidden', visible > 0);
}
window.filterStockOut = filterStockOut;

function filterAdjustments() {
    const search = (document.getElementById('adj-search')?.value || '').toLowerCase().trim();
    const prodName = document.getElementById('adj-name-filter')?.value || '';
    const category = document.getElementById('adj-category-filter')?.value || '';
    const rows = document.querySelectorAll('#adj-tbody tr');
    let visible = 0;
    rows.forEach(row => {
        const id = row.cells[0]?.textContent.toLowerCase().trim() || '';
        const name = row.cells[1]?.textContent.trim() || 'Item';
        const cat = row.cells[2]?.textContent.trim() || 'General';
        const matchSearch = !search || id.includes(search) || isSimilarProductName(name, search) || name.toLowerCase().includes(search);
        const matchName = !prodName || isSimilarProductName(name, prodName);
        const matchCat = !category || cat.toLowerCase() === category.toLowerCase();
        if (matchSearch && matchName && matchCat) { row.style.display = ''; visible++; }
        else row.style.display = 'none';
    });
    document.getElementById('adj-empty')?.classList.toggle('hidden', visible > 0);
}
window.filterAdjustments = filterAdjustments;


// ======== 10. ATTACHMENT VIEWERS & LIGHTBOX ========

let _currentAttachmentUrl = '';
let _currentAttachmentName = '';

function base64ToBlob(base64Data, contentType = '') {
    const parts = base64Data.split(';base64,');
    const type = contentType || (parts[0] ? parts[0].replace('data:', '') : '');
    const raw = window.atob(parts.length > 1 ? parts[1] : parts[0]);
    const rawLength = raw.length;
    const uInt8Array = new Uint8Array(rawLength);
    for (let i = 0; i < rawLength; ++i) {
        uInt8Array[i] = raw.charCodeAt(i);
    }
    return new Blob([uInt8Array], { type: type || 'application/octet-stream' });
}

function openAttachmentOutside(fileUrl, fileName) {
    const url = fileUrl || _currentAttachmentUrl;
    const name = fileName || _currentAttachmentName || 'file';
    if (!url) return;

    if (url.startsWith('data:')) {
        try {
            const mime = url.substring(url.indexOf(':') + 1, url.indexOf(';'));
            const blob = base64ToBlob(url, mime);
            const blobUrl = URL.createObjectURL(blob);
            window.open(blobUrl, '_blank');
        } catch (e) {
            const win = window.open();
            if (win) win.document.write(`<iframe src="${url}" frameborder="0" style="border:0; top:0; left:0; bottom:0; right:0; width:100%; height:100%;" allowfullscreen></iframe>`);
        }
    } else {
        window.open(url, '_blank', 'noopener,noreferrer');
    }
}
window.openAttachmentOutside = openAttachmentOutside;

function viewAttachment(fileUrl, fileName) {
    _currentAttachmentUrl = fileUrl || '';
    _currentAttachmentName = fileName || 'Attachment';

    const modal = document.getElementById('attachment-modal');
    const title = document.getElementById('attachment-modal-title');
    const body = document.getElementById('attachment-modal-body');
    const downloadBtn = document.getElementById('attachment-modal-download');

    if (!modal || !body) return;

    title.textContent = fileName || 'Attachment Preview';
    downloadBtn.href = fileUrl;
    downloadBtn.download = fileName || 'download';

    const isRasterImage = fileUrl.startsWith('data:image/') || /\.(jpg|jpeg|png|gif|webp)$/i.test(fileName);
    const isPDF = fileUrl.startsWith('data:application/pdf') || /\.pdf$/i.test(fileName);

    if (isRasterImage) {
        body.innerHTML = `<img src="${fileUrl}" alt="${escapeHtml(fileName)}" style="max-width: 100%; max-height: 55vh; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.1); object-fit: contain; cursor: pointer;" title="Click to open outside" onclick="openAttachmentOutside()">`;
    } else if (isPDF) {
        body.innerHTML = `<iframe src="${fileUrl}" style="width: 100%; height: 55vh; border: 1px solid #cbd5e1; border-radius: 8px;"></iframe>`;
    } else {
        body.innerHTML = `
            <div style="padding: 30px; text-align: center;">
                <i class="ph ph-file-arrow-down" style="font-size: 3.5rem; color: #3b82f6; margin-bottom: 12px; display: block;"></i>
                <div style="font-weight: 600; font-size: 1rem; color: #1e293b; margin-bottom: 6px;">${escapeHtml(fileName)}</div>
                <div style="font-size: 0.85rem; color: #64748b; margin-bottom: 14px;">Preview is not available directly in modal. Click below to view outside or download.</div>
                <button type="button" class="btn-primary" onclick="openAttachmentOutside()" style="display:inline-flex; align-items:center; gap:6px;">
                    <i class="ph ph-arrow-square-out"></i> Open in New Tab
                </button>
            </div>
        `;
    }

    modal.classList.remove('hidden');
}
window.viewAttachment = viewAttachment;

function closeAttachmentModal() {
    const modal = document.getElementById('attachment-modal');
    if (modal) modal.classList.add('hidden');
}
window.closeAttachmentModal = closeAttachmentModal;

function openLightbox(imgSrc) {
    if (!imgSrc) return;
    const lightbox = document.getElementById('attachmentLightbox');
    const imgEl = document.getElementById('lightboxImage');
    if (lightbox && imgEl) {
        imgEl.src = imgSrc;
        lightbox.classList.add('active');
        lightbox.style.display = 'flex';
        return;
    }

    // Fallback dynamic lightbox if static element is missing
    let box = document.getElementById('image-lightbox');
    if (!box) {
        box = document.createElement('div');
        box.id = 'image-lightbox';
        box.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;background:rgba(0,0,0,0.85);z-index:99999;display:flex;align-items:center;justify-content:center;cursor:pointer;';
        box.innerHTML = '<img src="" style="max-width:90vw;max-height:90vh;border-radius:8px;box-shadow:0 8px 32px rgba(0,0,0,0.5);">';
        box.onclick = () => box.remove();
        document.body.appendChild(box);
    }
    box.querySelector('img').src = imgSrc;
}
window.openLightbox = openLightbox;

function closeLightbox(event) {
    if (event && event.target && event.target.tagName === 'IMG') {
        return; // Don't close if clicking on the image itself
    }
    const lightbox = document.getElementById('attachmentLightbox');
    if (lightbox) {
        lightbox.classList.remove('active');
        lightbox.style.display = 'none';
    }
    const box = document.getElementById('image-lightbox');
    if (box) box.remove();
}
window.closeLightbox = closeLightbox;

// Close lightbox on Escape key
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeLightbox();
        closeAttachmentModal();
    }
});


// ======== 11. AUDIT TRAIL ENGINE ========

let _auditLogs = [];

function getCurrentUser() {
    try {
        const stored = sessionStorage.getItem('currentUser') || localStorage.getItem('currentUser');
        if (stored) {
            const userObj = JSON.parse(stored);
            if (userObj && (userObj.username || userObj.email)) {
                return userObj.username || userObj.email;
            }
        }
    } catch (e) { }
    return 'Admin';
}
window.getCurrentUser = getCurrentUser;

function loadAuditLogs() {
    try {
        const stored = localStorage.getItem('inventory_audit_logs');
        if (stored) {
            const parsedLogs = JSON.parse(stored);
            _auditLogs = Array.isArray(parsedLogs)
                ? parsedLogs.filter(log => !isLegacySeedAuditLog(log))
                : [];
            if (_auditLogs.length !== parsedLogs.length) {
                localStorage.setItem('inventory_audit_logs', JSON.stringify(_auditLogs));
            }
        } else {
            _auditLogs = [];
        }
    } catch (e) {
        _auditLogs = [];
    }
    renderAuditLogsTable(_auditLogs);
    renderDashboardRecentActivity();
}
window.loadAuditLogs = loadAuditLogs;

function isLegacySeedAuditLog(log) {
    const seedRecords = {
        '1': ['Product Stock', '1-14', 'A4 Printer Paper'],
        '2': ['Adjustments', '1-13', 'Stapler'],
        '3': ['Stock Out', '1-12', 'Office Desk'],
        '4': ['Stock In', '1-11', 'Bluetooth Headphones']
    };
    const seed = seedRecords[String(log?.id)];
    return Boolean(seed
        && log?.module === seed[0]
        && log?.recordId === seed[1]
        && log?.recordName === seed[2]);
}

function logAudit(action, module, details, recordId = '', recordName = '') {
    const user = getCurrentUser();
    const newLog = {
        id: Date.now(),
        timestamp: new Date().toLocaleString('en-US', {
            month: 'short', day: 'numeric', year: 'numeric',
            hour: 'numeric', minute: '2-digit', second: '2-digit'
        }),
        module: module,
        action: action,
        recordId: recordId,
        recordName: recordName,
        details: details,
        user: user
    };
    _auditLogs.unshift(newLog);
    try {
        localStorage.setItem('inventory_audit_logs', JSON.stringify(_auditLogs));
    } catch (e) { }
    renderAuditLogsTable(_auditLogs);
    if (typeof renderDashboardRecentActivity === 'function') {
        renderDashboardRecentActivity();
    }

    // Also persist to Supabase audit_trail table
    if (typeof sbInsert === 'function') {
        const table = window.AUDIT_TRAIL_TABLE || 'audit_trail';
        Promise.resolve(sbInsert(table, {
            action_type: action || 'Added',
            module: module || 'System',
            user_name: user || 'Admin',
            item_id: recordId ? String(recordId) : null,
            item_name: recordName ? String(recordName) : null,
            details: details || null
        })).then(res => {
            if (res && res.error) {
                console.warn('Audit log database error:', res.error);
            } else if (Array.isArray(res?.data) && res.data[0]?.id) {
                newLog.id = res.data[0].id;
                try { localStorage.setItem('inventory_audit_logs', JSON.stringify(_auditLogs)); } catch (e) { }
            }
        }).catch(error => {
            console.warn('Audit log database error:', error);
        });
    }
}
window.logAudit = logAudit;

function canClearAuditLogClient() {
    try {
        const stored = sessionStorage.getItem('currentUser') || localStorage.getItem('currentUser');
        const user = stored ? JSON.parse(stored) : null;
        if (!user) return false;
        const email = String(user.email || '').trim().toLowerCase();
        const username = String(user.username || '').trim().toLowerCase();
        const role = String(user.role || '').trim().toLowerCase();
        return email === 'rosinah.razak@gmail.com' || username === 'admin' || role === 'admin';
    } catch (e) {
        return false;
    }
}

function updateClearAuditButtonVisibility() {
    const btn = document.getElementById('clear-audit-log-btn');
    if (!btn) return;
    const allowed = canClearAuditLogClient();
    btn.classList.toggle('hidden', !allowed);
    btn.style.display = allowed ? 'inline-flex' : 'none';
}

function renderAuditLogsTable(logs) {
    updateClearAuditButtonVisibility();
    const tbody = document.getElementById('audit-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (!logs || logs.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:24px;color:#94a3b8;">No audit trail events found.</td></tr>';
        return;
    }

    logs.forEach(log => {
        const tr = document.createElement('tr');
        const badgeColor = log.action === 'Added' ? '#10b981' : log.action === 'Edited' ? '#3b82f6' : '#ef4444';
        const badgeBg = log.action === 'Added' ? '#dcfce7' : log.action === 'Edited' ? '#dbeafe' : '#fee2e2';

        tr.innerHTML = `
            <td class="cell-muted" style="white-space:nowrap;font-size:0.8rem;">${escapeHtml(log.timestamp)}</td>
            <td class="cell-bold">${escapeHtml(log.user)}</td>
            <td><span class="badge" style="background:${badgeBg};color:${badgeColor};font-weight:600;">${escapeHtml(log.action)}</span></td>
            <td><span class="cell-muted" style="font-weight:500;">${escapeHtml(log.module)}</span></td>
            <td style="max-width:320px;white-space:normal;font-size:0.825rem;color:#334155;">${escapeHtml(log.details)}</td>
            <td class="cell-muted" style="font-size:0.8rem;">${escapeHtml(log.recordId || '')}</td>
        `;
        tbody.appendChild(tr);
    });
}

function filterAuditLogs() {
    const search = (document.getElementById('audit-search')?.value || '').toLowerCase().trim();
    const action = document.getElementById('audit-action-filter')?.value || '';
    const module = document.getElementById('audit-module-filter')?.value || '';

    const filtered = _auditLogs.filter(log => {
        const text = `${log.timestamp} ${log.user} ${log.action} ${log.module} ${log.details} ${log.recordId} ${log.recordName}`.toLowerCase();
        const matchSearch = !search || text.includes(search);
        const matchAction = !action || log.action === action;
        const matchModule = !module || log.module === module;
        return matchSearch && matchAction && matchModule;
    });

    renderAuditLogsTable(filtered);
}
window.filterAuditLogs = filterAuditLogs;
window.filterAudit = filterAuditLogs;

async function clearAuditLog() {
    if (!canClearAuditLogClient()) {
        if (typeof showToast === 'function') {
            showToast('Only admin or rosinah.razak@gmail.com can clear the audit log.', 'warning');
        }
        return;
    }
    if (!confirm('Are you sure you want to clear all audit logs? This cannot be undone.')) return;
    if (typeof sbDelete === 'function') {
        try {
            const table = window.AUDIT_TRAIL_TABLE || 'audit_trail';
            const res = await sbDelete(table, { 'id': 'not.is.null' });
            if (res && res.error) {
                if (typeof showToast === 'function') showToast(res.error.message || 'Could not clear audit log.', 'error');
                return;
            }
        } catch (e) {
            console.warn('Clear audit DB error:', e);
            if (typeof showToast === 'function') showToast('Could not clear audit log.', 'error');
            return;
        }
    }
    _auditLogs = [];
    renderAuditLogsTable(_auditLogs);
    if (typeof renderDashboardRecentActivity === 'function') {
        renderDashboardRecentActivity();
    }
    try { localStorage.removeItem('inventory_audit_logs'); } catch (e) { }
    if (typeof showToast === 'function') showToast('Audit log cleared.', 'success');
}
window.clearAuditLog = clearAuditLog;

function viewRecordHistory(recordId, recordName) {
    const modal = document.getElementById('record-history-modal');
    const title = document.getElementById('history-modal-title');
    const subtitle = document.getElementById('history-modal-subtitle');
    const timeline = document.getElementById('history-timeline');

    if (!modal || !timeline) return;

    title.textContent = `History: ${recordName || recordId}`;
    subtitle.textContent = `Audit events and changes for Record ID #${recordId}`;
    timeline.innerHTML = '';

    const relevant = _auditLogs.filter(l => l.recordId === recordId || (recordName && l.recordName === recordName));

    if (relevant.length === 0) {
        timeline.innerHTML = '<div style="text-align:center;padding:24px;color:#94a3b8;">No audit history found for this item.</div>';
    } else {
        relevant.forEach(log => {
            const item = document.createElement('div');
            item.style.cssText = 'border-left:2px solid #cbd5e1;padding-left:16px;margin-bottom:18px;position:relative;';
            item.innerHTML = `
                <div style="position:absolute;left:-6px;top:0;width:10px;height:10px;border-radius:50%;background:#3b82f6;"></div>
                <div style="font-size:0.75rem;color:#64748b;font-weight:600;">${escapeHtml(log.timestamp)}  by ${escapeHtml(log.user)}</div>
                <div style="font-weight:600;font-size:0.85rem;color:#1e293b;margin:2px 0;">${escapeHtml(log.action)} in ${escapeHtml(log.module)}</div>
                <div style="font-size:0.8rem;color:#475569;">${escapeHtml(log.details)}</div>
            `;
            timeline.appendChild(item);
        });
    }

    modal.classList.remove('hidden');
}
window.viewRecordHistory = viewRecordHistory;

function closeRecordHistoryModal() {
    const modal = document.getElementById('record-history-modal');
    if (modal) modal.classList.add('hidden');
}
window.closeRecordHistoryModal = closeRecordHistoryModal;

function viewHistoryFromContextMenu(moduleName) {
    let btn = null;
    if (moduleName === 'Product Stock') btn = _stkActiveBtn;
    else if (moduleName === 'Stock In') btn = _siActiveBtn;
    else if (moduleName === 'Stock Out') btn = _soActiveBtn;
    else if (moduleName === 'Adjustments') btn = _adjActiveBtn;

    if (btn) {
        const row = btn.closest('tr');
        if (row && row.cells.length >= 2) {
            const stockId = row.cells[0].textContent.trim();
            const name = row.cells[1].textContent.trim();
            document.querySelectorAll('.context-menu').forEach(m => m.classList.add('hidden'));
            viewRecordHistory(stockId, name);
            return;
        }

    }
    document.querySelectorAll('.context-menu').forEach(m => m.classList.add('hidden'));
}
window.viewHistoryFromContextMenu = viewHistoryFromContextMenu;

document.addEventListener('DOMContentLoaded', () => {
    loadAuditLogs();
});


// ======== 12. UTILITY HELPERS ========

if (typeof window.escapeHtml !== 'function') {
    window.escapeHtml = function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    };
}

async function handleLogout(event) {
    if (event) event.preventDefault();
    if (window.authClient) {
        const { data, error: sessionError } = await window.authClient.auth.getSession();
        if (sessionError) {
            console.error('Could not read the Supabase Auth session during logout:', sessionError);
        } else if (data.session) {
            const { error } = await window.authClient.auth.signOut();
            if (error) console.error('Failed to sign out from Supabase Auth:', error);
        }
    }
    localStorage.removeItem('currentUser');
    sessionStorage.removeItem('currentUser');
    window.location.href = 'login.html';
}
window.handleLogout = handleLogout;


// ======== 13. SHARED MODAL ATTACHMENT ENGINE ========
// Handles file upload preview for Stock In (si-), Stock Out (so-), and Adjustments (adj-)
// The Products modal (stk-) has its own handlers already wired in dashboard.js sections 4/5.

// Per-modal attachment state: keyed by prefix ('si', 'so', 'adj')
const _modalAttachState = {
    si: { base64: null, name: '', removed: false },
    so: { base64: null, name: '', removed: false },
    adj: { base64: null, name: '', removed: false }
};

/**
 * Called by onchange="handleModalFileSelected('si', event)" on each file input.
 */
function handleModalFileSelected(prefix, e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    if (typeof validateAttachmentFileSize === 'function' && !validateAttachmentFileSize(file)) {
        e.target.value = '';
        return;
    }

    const state = _modalAttachState[prefix];
    state.name = file.name;
    state.removed = false;

    const reader = new FileReader();
    reader.onload = evt => {
        state.base64 = evt.target.result;
        _renderModalAttachPreview(prefix, state.base64, state.name, file.size);
    };
    reader.readAsDataURL(file);
}
window.handleModalFileSelected = handleModalFileSelected;

/**
 * Drag-and-drop handler for modal upload dropzones.
 */
function handleModalDrop(prefix, e) {
    e.preventDefault();
    const files = e.dataTransfer ? e.dataTransfer.files : null;
    if (!files || files.length === 0) return;
    const file = files[0];

    if (typeof validateAttachmentFileSize === 'function' && !validateAttachmentFileSize(file)) {
        return;
    }

    const fileInput = document.getElementById(prefix + '-attachment');
    if (fileInput) {
        try {
            const dt = new DataTransfer();
            dt.items.add(file);
            fileInput.files = dt.files;
        } catch (err) {
            // DataTransfer may not be supported in older contexts; proceed
        }
    }

    const state = _modalAttachState[prefix];
    state.name = file.name;
    state.removed = false;

    const reader = new FileReader();
    reader.onload = evt => {
        state.base64 = evt.target.result;
        _renderModalAttachPreview(prefix, state.base64, state.name, file.size);
    };
    reader.readAsDataURL(file);
}
window.handleModalDrop = handleModalDrop;

/**
 * Called by the X button inside each preview card.
 */
function clearModalAttachment(prefix) {
    const state = _modalAttachState[prefix];
    state.base64 = null;
    state.name = '';
    state.removed = true;

    const fileInput = document.getElementById(prefix + '-attachment');
    if (fileInput) fileInput.value = '';

    const card = document.getElementById(prefix + '-attachment-preview-card');
    if (card) card.style.display = 'none';
}
window.clearModalAttachment = clearModalAttachment;

/**
 * Returns current attachment for a modal prefix, or null if none.
 * @returns {{ base64: string, name: string } | null}
 */
function getModalAttachment(prefix) {
    const state = _modalAttachState[prefix];
    if (state && state.base64 && state.name) {
        return { base64: state.base64, name: state.name };
    }
    return null;
}
window.getModalAttachment = getModalAttachment;

/**
 * Resets modal attachment state (called by close/clear handlers).
 */
function resetModalAttachment(prefix) {
    const state = _modalAttachState[prefix];
    if (state) {
        state.base64 = null;
        state.name = '';
        state.removed = false;
    }
    const fileInput = document.getElementById(prefix + '-attachment');
    if (fileInput) fileInput.value = '';
    const card = document.getElementById(prefix + '-attachment-preview-card');
    if (card) card.style.display = 'none';
}
window.resetModalAttachment = resetModalAttachment;

/**
 * Preview attachment from Stock In, Stock Out, or Adjustments modals.
 */
function previewGenericModalAttachment(prefix) {
    const state = _modalAttachState[prefix];
    if (!state || !state.base64) return;
    const isImg = state.base64.startsWith('data:image/') || /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(state.name);
    if (isImg && typeof window.openLightbox === 'function') {
        window.openLightbox(state.base64);
    } else if (typeof window.openAttachmentOutside === 'function') {
        window.openAttachmentOutside(state.base64, state.name);
    }
}
window.previewGenericModalAttachment = previewGenericModalAttachment;

/**
 * Removes attachment from a table row cell and syncs to Supabase.
 */
async function deleteRowAttachment(btn) {
    if (!confirm('Are you sure you want to remove this attachment?')) return;
    const td = btn?.closest('td');
    const tr = btn?.closest('tr');
    if (td) {
        td.innerHTML = '<span class="cell-muted"></span>';
        saveAllMovementTables();
    }
    if (tr && tr.dataset && tr.dataset.id && typeof sbUpdate === 'function') {
        const rowId = tr.dataset.id;
        const parentTbody = tr.closest('tbody');
        const tableByTbodyId = {
            'adj-tbody': ADJUSTMENTS_TABLE,
            'stock-in-tbody': STOCK_IN_TABLE,
            'stock-out-tbody': STOCK_OUT_TABLE,
            'stock-tbody': PRODUCT_STOCK_TABLE
        };
        const table = parentTbody ? tableByTbodyId[parentTbody.id] : null;
        if (table) {
            try {
                await sbUpdate(table, { 'id': `eq.${rowId}` }, { attachment_id: null });
            } catch (err) {
                console.warn('Failed to clear attachment in DB:', err);
            }
        }
    }
}
window.deleteRowAttachment = deleteRowAttachment;

/**
 * Renders the inline preview card (image thumb or file icon + View & Remove buttons) inside a modal.
 */
function _renderModalAttachPreview(prefix, base64, name, sizeBytes) {
    const card = document.getElementById(prefix + '-attachment-preview-card');
    const img = document.getElementById(prefix + '-preview-img');
    const icon = document.getElementById(prefix + '-preview-icon');
    const nameEl = document.getElementById(prefix + '-preview-filename');
    const sizeEl = document.getElementById(prefix + '-preview-filesize');

    if (!card) return;

    if (!base64) {
        card.style.display = 'none';
        return;
    }

    const isImage = base64.startsWith('data:image/') || /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(name);

    if (isImage) {
        if (img) { img.src = base64; img.style.display = 'block'; }
        if (icon) icon.style.display = 'none';
    } else {
        if (img) img.style.display = 'none';
        if (icon) icon.style.display = 'flex';
    }

    if (nameEl) nameEl.textContent = name || 'Attachment';
    if (sizeEl) sizeEl.textContent = sizeBytes ? `${(sizeBytes / 1024).toFixed(1)} KB` : 'Attached';

    card.style.display = 'flex';
}

/**
 * Builds the attachment cell HTML for a table row (exact thumbnail + round red trash button).
 */
function _buildAttachmentCellHtml(base64, name) {
    if (!base64 || !name) return '<span class="cell-muted"></span>';

    const isImage = base64.startsWith('data:image/') || /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(name);

    if (isImage) {
        return `
            <div class="attachment-list">
                <div class="attachment-card">
                    <img src="${escapeHtml(base64)}" 
                         class="attachment-thumb" 
                         alt="${escapeHtml(name)}" 
                         title="Click to view full preview: ${escapeHtml(name)}"
                         onclick="openLightbox(this.src)">
                    <button type="button" 
                            class="attachment-delete-btn" 
                            title="Remove attachment"
                            onclick="deleteRowAttachment(this)">
                        <i class="ph ph-trash"></i>
                    </button>
                </div>
            </div>
        `;
    } else {
        return `
            <div class="attachment-list">
                <div class="attachment-card">
                    <div class="attachment-thumb" 
                         style="display:flex; align-items:center; justify-content:center; background:#eff6ff; color:#2563eb; font-size:1.3rem; cursor:pointer;"
                         title="Click to open ${escapeHtml(name)}"
                         data-url="${escapeHtml(base64)}"
                         data-name="${escapeHtml(name)}"
                         onclick="openAttachmentOutside(this.dataset.url, this.dataset.name)">
                        <i class="ph ph-file-text"></i>
                    </div>
                    <button type="button" 
                            class="attachment-delete-btn" 
                            title="Remove attachment"
                            onclick="deleteRowAttachment(this)">
                        <i class="ph ph-trash"></i>
                    </button>
                </div>
            </div>
        `;
    }
}
window._buildAttachmentCellHtml = _buildAttachmentCellHtml;




const PRODUCT_STOCK_TABLE = 'product_stock';
const STOCK_IN_TABLE = 'stock_in';
const STOCK_OUT_TABLE = 'stock_out';
const ADJUSTMENTS_TABLE = 'adjustments';
const AUDIT_TRAIL_TABLE = 'audit_trail';
window.PRODUCT_STOCK_TABLE = window.PRODUCT_STOCK_TABLE || PRODUCT_STOCK_TABLE;
window.PRODUCTS_TABLE = window.PRODUCTS_TABLE || 'products';
window.STOCK_IN_TABLE = window.STOCK_IN_TABLE || STOCK_IN_TABLE;
window.STOCK_OUT_TABLE = window.STOCK_OUT_TABLE || STOCK_OUT_TABLE;
window.ADJUSTMENTS_TABLE = window.ADJUSTMENTS_TABLE || ADJUSTMENTS_TABLE;
window.AUDIT_TRAIL_TABLE = AUDIT_TRAIL_TABLE;



let _isFetchingAllData = false;
async function loadAllDataFromDB() {
    if (_isFetchingAllData) return;
    _isFetchingAllData = true;
    try {
        await Promise.allSettled([
            loadProductStockFromDB(),
            loadStockInFromDB(),
            loadStockOutFromDB(),
            loadAdjustmentsFromDB(),
            loadAuditFromDB()
        ]);
        updateDashboardStats();


        if (typeof initDashboardCharts === 'function') {
            try {
                await initDashboardCharts();
            } catch (err) {
                console.warn('Dashboard charts refresh error:', err);
            }
        }

        const repPage = document.getElementById('page-reports');
        if (repPage && repPage.classList.contains('active')) {
            if (typeof window.switchReportTab === 'function') {
                window.switchReportTab(_currentReportTab || 'current-stock');
            }
        }
    } finally {
        _isFetchingAllData = false;
    }
}
window.loadAllDataFromDB = loadAllDataFromDB;


let _inFlightStockMapPromise = null;
async function getAuthoritativeStockBalanceMap(forceRefresh = false) {
    if (!window._stockBalanceMap) window._stockBalanceMap = {};
    if (!forceRefresh && _inFlightStockMapPromise) return _inFlightStockMapPromise;

    _inFlightStockMapPromise = (async () => {
        const stockMap = {};
        const priceMap = {};
        const namePriceMap = {};
        let allIns = [];
        let allOuts = [];
        let allAdjs = [];
        let allPs = [];

        try {
            const [inRes, outRes, adjRes, psRes] = await Promise.all([
                sbSelectAll(STOCK_IN_TABLE),
                sbSelectAll(STOCK_OUT_TABLE),
                sbSelectAll(ADJUSTMENTS_TABLE),
                sbSelectAll(PRODUCT_STOCK_TABLE)
            ]);
            allIns = inRes?.data || [];
            allOuts = outRes?.data || [];
            allAdjs = adjRes?.data || [];
            allPs = psRes?.data || [];
        } catch (e) {
            console.warn('getAuthoritativeStockBalanceMap fetch error:', e);
        }

        const inSumMap = {};
        const outSumMap = {};

        allIns.forEach(si => {
            const sid = String(si.stock_id || '').trim().toLowerCase();
            const cost = parseFloat(si.cost) || 0;
            if (sid && cost > 0) priceMap[sid] = cost;
            const sname = String(si.product_name || '').trim().toLowerCase();
            if (sname && cost > 0 && !namePriceMap[sname]) namePriceMap[sname] = cost;
            if (sid) {
                inSumMap[sid] = (inSumMap[sid] || 0) + (parseInt(si.qty_in, 10) || 0);
            }
        });

        allOuts.forEach(so => {
            const sid = String(so.stock_id || '').trim().toLowerCase();
            if (sid) {
                outSumMap[sid] = (outSumMap[sid] || 0) + (parseInt(so.qty_out, 10) || 0);
            }
        });

        allPs.forEach(ps => {
            const sid = String(ps.stock_id || '').trim().toLowerCase();
            if (sid) {
                stockMap[sid] = {
                    stock_id: ps.stock_id,
                    product_name: ps.product_name,
                    category: ps.category,
                    rawStatus: ps.status || '',
                    rawQtyIn: toInteger(ps.qty_in),
                    rawQtyOut: toInteger(ps.qty_out)
                };
            }
        });

        const allStockIds = new Set([
            ...Object.keys(inSumMap),
            ...Object.keys(outSumMap),
            ...Object.keys(stockMap)
        ]);

        allStockIds.forEach(sidKey => {
            const hasMovements = inSumMap[sidKey] !== undefined || outSumMap[sidKey] !== undefined;
            const existing = stockMap[sidKey] || {};
            let finalQtyIn = hasMovements ? (inSumMap[sidKey] || 0) : (existing.rawQtyIn || 0);
            let finalQtyOut = hasMovements ? (outSumMap[sidKey] || 0) : (existing.rawQtyOut || 0);
            let balance = Math.max(0, finalQtyIn - finalQtyOut);

            const adjRows = allAdjs.filter(a => String(a.stock_id || '').trim().toLowerCase() === sidKey);
            const latestAdj = adjRows && adjRows[0];
            if (latestAdj && latestAdj.new_qty != null) {
                const adjTime = latestAdj.created_at ? new Date(latestAdj.created_at).getTime() : 0;
                const baseQty = parseInt(latestAdj.new_qty, 10) || 0;
                const insAfter = allIns.filter(r => String(r.stock_id || '').trim().toLowerCase() === sidKey && new Date(r.created_at).getTime() > adjTime)
                    .reduce((s, r) => s + (parseInt(r.qty_in, 10) || 0), 0);
                const outsAfter = allOuts.filter(r => String(r.stock_id || '').trim().toLowerCase() === sidKey && new Date(r.created_at).getTime() > adjTime)
                    .reduce((s, r) => s + (parseInt(r.qty_out, 10) || 0), 0);
                balance = Math.max(0, baseQty + insAfter - outsAfter);
                finalQtyIn = balance + finalQtyOut;
            }

            const rawStatus = existing.rawStatus || '';
            const status = resolveEffectiveStatus(balance, rawStatus);

            window._stockBalanceMap[sidKey] = balance;

            stockMap[sidKey] = {
                stock_id: existing.stock_id || sidKey,
                product_name: existing.product_name || '',
                category: existing.category || '',
                qty_in: finalQtyIn,
                qty_out: finalQtyOut,
                balance: balance,
                status: status,
                price: priceMap[sidKey] || 0
            };
        });

        return { stockMap, priceMap, namePriceMap, allIns, allOuts, allAdjs };
    })();

    try {
        return await _inFlightStockMapPromise;
    } finally {
        setTimeout(() => { _inFlightStockMapPromise = null; }, 500);
    }
}
window.getAuthoritativeStockBalanceMap = getAuthoritativeStockBalanceMap;


async function loadProductStockFromDB() {
    if (typeof sbSelectAll !== 'function') return;
    const tbody = document.getElementById('stock-tbody');
    if (!tbody) return;

    const { data, error } = await sbSelectAll(PRODUCT_STOCK_TABLE);
    if (error) { console.warn('loadProductStockFromDB error:', error); return; }
    window._cachedProductStock = data || [];

    const uniqueData = [];
    const seenIds = new Set();
    if (data) {
        data.forEach(row => {
            const sid = (row.stock_id || '').toString().trim().toLowerCase();
            if (sid) {
                if (!seenIds.has(sid)) {
                    seenIds.add(sid);
                    uniqueData.push(row);
                }
            } else {
                const rid = (row.id || '').toString();
                if (rid && !seenIds.has(rid)) {
                    seenIds.add(rid);
                    uniqueData.push(row);
                } else if (!rid) {
                    uniqueData.push(row);
                }
            }
        });
    }

    tbody.innerHTML = '';
    const emptyEl = document.getElementById('stock-empty');

    if (uniqueData.length === 0) {
        if (emptyEl) emptyEl.classList.remove('hidden');
        saveTableToStorage('stock-tbody', 'inventory_stock_table_v3');
        return;
    }

    const { stockMap, priceMap, namePriceMap } = await getAuthoritativeStockBalanceMap();

    if (emptyEl) emptyEl.classList.add('hidden');
    tbody.innerHTML = '';
    uniqueData.forEach(row => {
        const sidKey = String(row.stock_id || '').trim().toLowerCase();
        const authoritative = stockMap[sidKey];

        const finalQtyIn = authoritative ? authoritative.qty_in : toInteger(row.qty_in);
        const finalQtyOut = authoritative ? authoritative.qty_out : toInteger(row.qty_out);
        const balance = authoritative ? authoritative.balance : Math.max(0, finalQtyIn - finalQtyOut);

        const updatedAt = row.updated_at
            ? new Date(row.updated_at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
            : (row.created_at ? new Date(row.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

        let attachHtml = '<span class="cell-muted"></span>';
        const attVal = row.attachment_url || row.attachment_id;
        if (attVal) {
            try {
                const att = typeof attVal === 'string' && attVal.startsWith('{') ? JSON.parse(attVal) : attVal;
                attachHtml = _buildAttachmentCellHtml(att.data || att.url || att, att.name || 'Attachment');
            } catch (e) {
                attachHtml = _buildAttachmentCellHtml(attVal, 'Attachment');
            }
        }

        const tr = document.createElement('tr');
        tr.dataset.id = row.stock_id || row.id;
        tr.dataset.dbId = row.id || '';
        tr.dataset.stockId = row.stock_id || '';
        const matchedProd = Array.isArray(window._allMasterProducts)
            ? window._allMasterProducts.find(p =>
                (row.product_id && (String(p.product_id) === String(row.product_id) || String(p.id) === String(row.product_id))) ||
                (row.stock_id && String(p.client_tag_number || '').trim().toLowerCase() === String(row.stock_id || '').trim().toLowerCase())
            )
            : null;
        const resolvedProductId = row.product_id || matchedProd?.product_id || matchedProd?.id || '';
        if (resolvedProductId) tr.dataset.productId = resolvedProductId;
        if (matchedProd) tr._productData = matchedProd;
        tr._stockData = row;
        tr.dataset.updatedAt = row.updated_at || '';
        tr.dataset.createdAt = row.created_at || '';
        tr.dataset.followupDate = row.followup_date || '';

        let rawStatus = String(row.status ?? matchedProd?.status ?? '').trim();
        const status = authoritative ? authoritative.status : resolveEffectiveStatus(balance, rawStatus, finalQtyIn);
        const snameKey = String(row.product_name || '').trim().toLowerCase();
        const unitPrice = priceMap[sidKey] || parseFloat(row.cost) || namePriceMap[snameKey] || 0;
        const stockValue = unitPrice * balance;
        const priceDisplay = (unitPrice > 0 && balance > 0) ? `BND ${stockValue.toLocaleString()}` : (unitPrice > 0 && balance === 0) ? 'BND 0' : '-';
        tr.dataset.unitCost = unitPrice || '';

        tr.innerHTML = `
            <td class="cell-muted">${escapeHtml(row.stock_id || '')}</td>
            <td class="cell-bold">${escapeHtml(row.product_name || '')}</td>
            <td class="cell-muted">${escapeHtml(row.category || '')}</td>
            <td class="cell-qty-in">${finalQtyIn}</td>
            <td class="cell-qty-out">${finalQtyOut}</td>
            <td>${balance}</td>
            <td class="cell-muted">${priceDisplay}</td>
            <td>${getProductStatusBadge(status)}</td>
            <td>${attachHtml}</td>
            <td class="cell-muted">${escapeHtml(updatedAt)}</td>
            <td><button class="dots-btn" title="More" onclick="openStockMenu(this)"><i class="ph ph-dots-three"></i></button></td>
        `;
        tbody.appendChild(tr);
    });

    saveTableToStorage('stock-tbody', 'inventory_stock_table_v3');

    if (typeof renderStatusDistributionChart === 'function') renderStatusDistributionChart();

    // Apply any filter that was set before this load (e.g. from dashboard stat card click)
    if (window._pendingStockFilter) {
        _applyPendingStockFilter();
    }
}
window.loadProductStockFromDB = loadProductStockFromDB;


async function loadStockInFromDB() {
    if (typeof sbSelectAll !== 'function') return;
    const tbody = document.getElementById('stock-in-tbody');
    if (!tbody) return;

    let { data, error } = await sbSelectAll(STOCK_IN_TABLE);
    if (error) { console.warn('loadStockInFromDB error:', error); return; }
    window._cachedStockIn = data || [];

    tbody.innerHTML = '';
    const emptyEl = document.getElementById('stock-in-empty');

    if (!data || data.length === 0) {
        if (emptyEl) emptyEl.classList.remove('hidden');
        saveTableToStorage('stock-in-tbody', 'inventory_stock_in_table_v3');
        return;
    }

    const { stockMap } = await getAuthoritativeStockBalanceMap();

    const masterMap = {};
    if (Array.isArray(window._allMasterProducts)) {
        window._allMasterProducts.forEach(p => {
            const tag = String(p.client_tag_number || '').trim().toLowerCase();
            if (tag) masterMap[tag] = p;
        });
    }

    if (emptyEl) emptyEl.classList.add('hidden');

    const seenStockIds = new Set();
    const unique = [];
    data.forEach(r => {
        const sid = String(r.stock_id || '').trim().toLowerCase();
        if (sid) {
            if (!seenStockIds.has(sid)) {
                seenStockIds.add(sid);
                unique.push(r);
            }
        } else {
            const rid = String(r.id || '').trim();
            if (rid && !seenStockIds.has(rid)) {
                seenStockIds.add(rid);
                unique.push(r);
            } else if (!rid) {
                unique.push(r);
            }
        }
    });
    tbody.innerHTML = '';
    unique.forEach(row => {
        const sid = String(row.stock_id || '').trim().toLowerCase();
        const stockInfo = stockMap[sid];
        const masterInfo = masterMap[sid];
        // Authoritative live balance from inventory movements and adjustments
        const balance = (stockInfo && stockInfo.balance != null) ? stockInfo.balance : Math.max(0, toInteger(row.qty_in));
        let rawStatus = row.status || stockInfo?.status || masterInfo?.status || '';
        const status = resolveEffectiveStatus(balance, rawStatus);

        let attachHtml = '<span class="cell-muted"></span>';
        const attVal = row.attachment_url || row.attachment_id;
        if (attVal) {
            try {
                const att = typeof attVal === 'string' && attVal.startsWith('{') ? JSON.parse(attVal) : attVal;
                attachHtml = _buildAttachmentCellHtml(att.data || att.url || att, att.name || 'Attachment');
            } catch (e) {
                attachHtml = _buildAttachmentCellHtml(attVal, 'Attachment');
            }
        }

        const tr = document.createElement('tr');
        tr.dataset.id = row.id;
        tr.dataset.stockId = row.stock_id || '';
        tr.dataset.followupDate = row.followup_date || '';
        tr.dataset.followupNotes = row.followup_notes || '';
        tr.dataset.createdAt = row.created_at || '';
        tr.dataset.status = status;
        tr._stockInData = row; // price/cost still lives here for the edit modal
        if (attVal) {
            tr.dataset.attachment = typeof attVal === 'object' ? JSON.stringify(attVal) : attVal;
        }
        tr.innerHTML = `
            <td class="cell-muted">${escapeHtml(row.stock_id || '')}</td>
            <td class="cell-bold">${escapeHtml(row.product_name || '')}</td>
            <td class="cell-muted">${escapeHtml(row.category || '')}</td>
            <td class="cell-qty-in">${row.qty_in ?? 0}</td>
            <td>${balance}</td>
            <td><button class="dots-btn" title="More" onclick="openStockInMenu(this)"><i class="ph ph-dots-three"></i></button></td>
        `;
        tbody.appendChild(tr);
    });

    saveTableToStorage('stock-in-tbody', 'inventory_stock_in_table_v3');
}
window.loadStockInFromDB = loadStockInFromDB;


async function recalcProductStockByStockId(stockId, preferredStatus = '', options = {}) {
    if (!stockId || typeof sbSelectAll !== 'function') return;
    try {
        const { data: ins } = await sbSelectAll(STOCK_IN_TABLE, { 'stock_id': `eq.${stockId}` });
        const { data: outs } = await sbSelectAll(STOCK_OUT_TABLE, { 'stock_id': `eq.${stockId}` });
        const hasMovements = (ins && ins.length > 0) || (outs && outs.length > 0);
        const sumIn = (ins || []).reduce((s, r) => s + (parseInt(r.qty_in) || 0), 0);
        const sumOut = (outs || []).reduce((s, r) => s + (parseInt(r.qty_out) || 0), 0);
        let finalBal = Math.max(0, sumIn - sumOut);
        let finalQtyIn = sumIn;
        let finalQtyOut = sumOut;
        let hasAdj = false;

        // Only trust a logged Adjustment if it's still the MOST RECENT event for this
        // stock_id. sbSelectAll always orders by created_at DESC, so [0] is the latest row
        // in each result set. Previously this applied the adjustment's new_qty as a
        // permanent override whenever ANY adjustment existed, which froze the balance/status
        // forever and silently ignored every Stock In/Out logged afterward. Now the
        // Check if an Adjustment exists for this stock_id.
        // If an adjustment exists, the balance is baseline adjustment quantity
        // PLUS any Stock In logged after the adjustment MINUS any Stock Out logged after the adjustment.
        try {
            const { data: adjRows } = await sbSelectAll(ADJUSTMENTS_TABLE, { 'stock_id': `eq.${stockId}` });
            const latestAdj = adjRows && adjRows[0];
            if (latestAdj && latestAdj.new_qty != null) {
                hasAdj = true;
                const adjTime = latestAdj.created_at ? new Date(latestAdj.created_at).getTime() : 0;
                const baseQty = parseInt(latestAdj.new_qty) || 0;


                const insAfter = (ins || []).filter(r => new Date(r.created_at).getTime() > adjTime)
                    .reduce((s, r) => s + (parseInt(r.qty_in) || 0), 0);
                const outsAfter = (outs || []).filter(r => new Date(r.created_at).getTime() > adjTime)
                    .reduce((s, r) => s + (parseInt(r.qty_out) || 0), 0);

                finalBal = Math.max(0, baseQty + insAfter - outsAfter);
                finalQtyIn = finalBal + sumOut;
            }
        } catch (e) { }


        const { data: ps } = _requireDbSuccess(
            await sbSelect(PRODUCT_STOCK_TABLE, { 'stock_id': `eq.${stockId}` }),
            'Failed to read Product Stock during recalculation'
        );
        const currentProductStock = Array.isArray(ps) ? ps[0] : ps || null;

        // If no stock_in, stock_out, or adjustment rows exist yet, preserve the direct product_stock quantities
        if (!hasMovements && !hasAdj && currentProductStock) {
            finalQtyIn = toInteger(currentProductStock.qty_in);
            finalQtyOut = toInteger(currentProductStock.qty_out);
            finalBal = Math.max(0, finalQtyIn - finalQtyOut);
        }

        const existingStatus = normalizeStatus(currentProductStock?.status || '');
        const status = (preferredStatus) && isManualStatus(preferredStatus) ? normalizeStatus(preferredStatus) :
            isManualStatus(existingStatus) ? existingStatus : computeStockStatus(finalBal, '', finalQtyIn);

        if (currentProductStock && currentProductStock.id) {
            _requireDbSuccess(
                await sbUpdate(PRODUCT_STOCK_TABLE, { 'stock_id': `eq.${stockId}` }, { qty_in: finalQtyIn, qty_out: finalQtyOut, status }),
                'Failed to update Product Stock during recalculation'
            );
        } else if (Array.isArray(ps) && ps.length > 0) {
            _requireDbSuccess(
                await sbUpdate(PRODUCT_STOCK_TABLE, { 'stock_id': `eq.${stockId}` }, { qty_in: finalQtyIn, qty_out: sumOut, status }),
                'Failed to update Product Stock during recalculation'
            );
        } else if (finalQtyIn > 0 || sumOut > 0) {

            _requireDbSuccess(
                await sbInsert(PRODUCT_STOCK_TABLE, { stock_id: stockId, product_name: (ins?.[0]?.product_name || outs?.[0]?.product_name || stockId), category: (ins?.[0]?.category || outs?.[0]?.category || ''), qty_in: finalQtyIn, qty_out: sumOut, status }),
                'Failed to create Product Stock during recalculation'
            );
        }

        const ignoreNoMatch = res => (res?.error?.code === 'NO_MATCH') ? { error: null, data: [] } : res;

        _requireDbSuccess(
            ignoreNoMatch(await sbUpdate(STOCK_IN_TABLE, { 'stock_id': `eq.${stockId}` }, { status })),
            'Failed to update Stock In status during recalculation'
        );
        _requireDbSuccess(
            ignoreNoMatch(await sbUpdate(STOCK_OUT_TABLE, { 'stock_id': `eq.${stockId}` }, { status })),
            'Failed to update Stock Out status during recalculation'
        );

        _requireDbSuccess(
            ignoreNoMatch(await sbUpdate(window.PRODUCTS_TABLE, { 'client_tag_number': `eq.${stockId}` }, { status })),
            'Failed to update Products status during recalculation'
        );

        if (Array.isArray(window._allMasterProducts)) {
            const found = window._allMasterProducts.find(p => String(p.client_tag_number || '').trim().toLowerCase() === stockId.toLowerCase());
            if (found) found.status = status;
        }

        const prodRow = Array.from(document.querySelectorAll('#products-tbody tr')).find(r => (r.cells[0]?.textContent.trim().toLowerCase() === stockId.toLowerCase()));
        if (prodRow && prodRow.cells[7]) {
            prodRow.cells[7].innerHTML = getProductStatusBadge(status);
        }

        const stockRow = Array.from(document.querySelectorAll('#stock-tbody tr')).find(r => (r.cells[0]?.textContent.trim().toLowerCase() === stockId.toLowerCase()));
        if (stockRow) {
            if (stockRow.cells[3]) stockRow.cells[3].textContent = finalQtyIn;
            if (stockRow.cells[4]) stockRow.cells[4].textContent = finalQtyOut;
            if (stockRow.cells[5]) stockRow.cells[5].textContent = finalBal;
            const inCost = parseFloat((ins || []).find(r => parseFloat(r.cost) > 0)?.cost) || 0;
            const unitCost = inCost || parseFloat(stockRow.dataset.unitCost || 0) || 0;
            if (unitCost > 0) {
                stockRow.dataset.unitCost = unitCost;
                if (stockRow.cells[6]) stockRow.cells[6].textContent = finalBal > 0 ? `BND ${(unitCost * finalBal).toLocaleString()}` : 'BND 0';
            }
            if (stockRow.cells[7]) stockRow.cells[7].innerHTML = getProductStatusBadge(status);
        }

        document.querySelectorAll('#stock-in-tbody tr').forEach(r => {
            if (r.cells[0]?.textContent.trim().toLowerCase() === stockId.toLowerCase()) {
                r.dataset.status = status;
                if (r.cells[4]) r.cells[4].textContent = finalBal;
            }
        });

        document.querySelectorAll('#stock-out-tbody tr').forEach(r => {
            if (r.cells[0]?.textContent.trim().toLowerCase() === stockId.toLowerCase()) {
                r.dataset.status = status;
                if (r.cells[4]) r.cells[4].textContent = finalBal;
            }
        });

        if (window._stockBalanceMap) window._stockBalanceMap[stockId.toLowerCase()] = finalBal;

        if (typeof renderStatusDistributionChart === 'function') renderStatusDistributionChart();
    } catch (e) {
        console.warn('recalcProductStock error:', e);
        if (options.throwOnError) throw e;
    }
}
window.recalcProductStockByStockId = recalcProductStockByStockId;



async function loadStockOutFromDB() {
    if (typeof sbSelectAll !== 'function') return;
    const tbody = document.getElementById('stock-out-tbody');
    if (!tbody) return;

    const { data, error } = await sbSelectAll(STOCK_OUT_TABLE);
    if (error) { console.warn('loadStockOutFromDB error:', error); return; }
    window._cachedStockOut = data || [];

    // Dynamically populate Stock Out category filter from live DB records
    const catFilterEl = document.getElementById('stock-out-category-filter');
    if (catFilterEl) {
        const prevVal = catFilterEl.value;
        const cats = [...new Set((data || []).map(r => (r.category || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
        catFilterEl.innerHTML = '<option value="">All Categories</option>';
        cats.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c;
            opt.textContent = c;
            catFilterEl.appendChild(opt);
        });
        if (prevVal && cats.includes(prevVal)) catFilterEl.value = prevVal;
    }

    tbody.innerHTML = '';
    const emptyEl = document.getElementById('stock-out-empty');

    if (!data || data.length === 0) {
        if (emptyEl) emptyEl.classList.remove('hidden');
        saveTableToStorage('stock-out-tbody', 'inventory_stock_out_table_v3');
        return;
    }

    const { stockMap } = await getAuthoritativeStockBalanceMap();

    const masterMap = {};
    if (Array.isArray(window._allMasterProducts)) {
        window._allMasterProducts.forEach(p => {
            const tag = String(p.client_tag_number || '').trim().toLowerCase();
            if (tag) masterMap[tag] = p;
        });
    }

    if (emptyEl) emptyEl.classList.add('hidden');
    // Deduplicate stock_out rows by stock_id so each product ID appears only once on the Stock Out page
    const seenStockIds = new Set();
    const uniqueData = data.filter(r => {
        const sid = String(r.stock_id || '').trim().toLowerCase();
        const dedupeKey = sid || r.id;
        if (dedupeKey && seenStockIds.has(dedupeKey)) return false;
        if (dedupeKey) seenStockIds.add(dedupeKey);
        return true;
    });
    tbody.innerHTML = '';
    uniqueData.forEach(row => {
        const sid = String(row.stock_id || '').trim().toLowerCase();
        const stockInfo = stockMap[sid];
        const masterInfo = masterMap[sid];
        // stockInfo.balance is already computed authoritatively from all movements and adjustments.
        const balance = (stockInfo != null && stockInfo.balance != null) ? stockInfo.balance : 0;
        let rawStatus = stockInfo?.status || masterInfo?.status || row.status || '';
        const status = resolveEffectiveStatus(balance, rawStatus);
        const createdAt = row.created_at
            ? new Date(row.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
            : '';
        const displayName = row.product_name || row.stock_name || '';

        let attachHtml = '<span class="cell-muted"></span>';
        const attVal = row.attachment_url || row.attachment_id;
        if (attVal) {
            try {
                const att = typeof attVal === 'string' && attVal.startsWith('{') ? JSON.parse(attVal) : attVal;
                attachHtml = _buildAttachmentCellHtml(att.data || att.url || att, att.name || 'Attachment');
            } catch (e) {
                attachHtml = _buildAttachmentCellHtml(attVal, 'Attachment');
            }
        }

        const tr = document.createElement('tr');
        tr.dataset.id = row.id;
        tr.dataset.createdAt = row.created_at || '';
        tr.dataset.status = status; // status still powers filtering/recalc, just not displayed
        tr.innerHTML = `
            <td class="cell-muted">${escapeHtml(row.stock_id || '')}</td>
            <td class="cell-bold">${escapeHtml(displayName)}</td>
            <td class="cell-muted">${escapeHtml(row.category || '')}</td>
            <td class="cell-qty-out">${row.qty_out ?? 0}</td>
            <td>${balance}</td>
            <td class="cell-muted">${escapeHtml(createdAt)}</td>
            <td>${attachHtml}</td>
            <td><button class="dots-btn" title="More" onclick="openStockOutMenu(this)"><i class="ph ph-dots-three"></i></button></td>
        `;
        tbody.appendChild(tr);
    });

    saveTableToStorage('stock-out-tbody', 'inventory_stock_out_table_v3');
}
window.loadStockOutFromDB = loadStockOutFromDB;


let _isLoadingAdjustments = false;
async function loadAdjustmentsFromDB() {
    if (_isLoadingAdjustments) return;
    _isLoadingAdjustments = true;
    try {
        if (typeof sbSelectAll !== 'function') return;
        const tbody = document.getElementById('adj-tbody');
        if (!tbody) return;

        const { data, error } = await sbSelectAll(ADJUSTMENTS_TABLE);
        if (error) { console.warn('loadAdjustmentsFromDB error:', error); return; }

        tbody.innerHTML = '';
        const emptyEl = document.getElementById('adj-empty');

        if (!data || data.length === 0) {
            if (emptyEl) emptyEl.classList.remove('hidden');
            saveTableToStorage('adj-tbody', 'inventory_adj_table_v3');
            return;
        }


        const stockMap = {};
        try {
            const { data: psData } = await sbSelectAll(PRODUCT_STOCK_TABLE);
            psData?.forEach(ps => {
                const sid = String(ps.stock_id || '').toLowerCase();
                if (sid) stockMap[sid] = ps;
            });
        } catch (e) { }

        if (emptyEl) emptyEl.classList.add('hidden');


        const seenIds = new Set();
        const unique = [];
        data.forEach(r => {
            const rowKey = r.id ? String(r.id) : (String(r.stock_id || '') + '_' + String(r.created_at || ''));
            if (rowKey && seenIds.has(rowKey)) return;
            if (rowKey) seenIds.add(rowKey);
            unique.push(r);
        });

        unique.forEach(row => {
            const createdAt = row.created_at
                ? new Date(row.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
                : '';
            const newQty = row.new_qty ?? 0;
            const sid = String(row.stock_id || '').toLowerCase();
            const parentStock = stockMap[sid];
            const oldQty = (row.old_qty != null && row.old_qty !== '')
                ? (parseInt(row.old_qty) || 0)
                : (parentStock ? (parseInt(parentStock.qty_in) || 0) : 0);
            const diff = newQty - oldQty;
            const diffStr = (diff >= 0 ? '+' : '') + diff;
            const diffColor = diff < 0 ? '#ef4444' : '#10b981';

            const tr = document.createElement('tr');
            tr.dataset.id = row.id;
            tr.dataset.reason = row.reason || 'Correction';
            tr.dataset.followupDate = row.followup_date || '';
            tr.dataset.followupNotes = row.followup_notes || '';
            const adjDocuments = parseAdjustmentDocuments(row.attachment_id || row.attachment_url);
            tr.dataset.attachments = JSON.stringify(adjDocuments);
            const adjAttachHtml = adjDocuments
                .map(doc => _buildAttachmentCellHtml(doc.data, doc.name))
                .join('');
            tr.innerHTML = `
                <td class="cell-muted">${escapeHtml(row.stock_id || '')}</td>
                <td class="cell-bold">${escapeHtml(row.product_name || '')}</td>
                <td class="cell-muted">${escapeHtml(row.category || '')}</td>
                <td>${oldQty}</td>
                <td>${newQty}</td>
                <td><span style="font-weight:600;color:${diffColor}">${diffStr}</span></td>
                <td class="cell-muted">${escapeHtml(createdAt)}</td>
                <td>${adjAttachHtml}</td>
                <td><button class="dots-btn" title="More" onclick="openAdjMenu(this)"><i class="ph ph-dots-three"></i></button></td>
            `;
            tbody.appendChild(tr);
        });

        saveTableToStorage('adj-tbody', 'inventory_adj_table_v3');
    } finally {
        _isLoadingAdjustments = false;
    }
}
window.loadAdjustmentsFromDB = loadAdjustmentsFromDB;


async function loadAuditFromDB() {
    if (typeof sbSelectAll !== 'function') return;

    const table = window.AUDIT_TRAIL_TABLE || 'audit_trail';
    const { data, error } = await sbSelectAll(table);
    if (error) { console.warn('loadAuditFromDB error:', error); return; }

    const rows = Array.isArray(data) ? data : [];
    const dbLogs = rows.map(row => ({
        id: row.id,
        createdAtMs: row.created_at ? new Date(row.created_at).getTime() : 0,
        timestamp: row.created_at
            ? new Date(row.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' })
            : '',
        action: row.action_type || 'Added',
        module: row.module || (row.action_description || '').replace(/^\[([^\]]+)\].*/, '$1') || 'System',
        details: row.details || (row.action_description || '').replace(/^\[[^\]]+\]\s*/, '') || '',
        user: row.user_name || 'Admin',
        recordId: row.item_id || '',
        recordName: row.item_name || ''
    }));

    dbLogs.sort((a, b) => (Number.isFinite(b.createdAtMs) ? b.createdAtMs : 0) - (Number.isFinite(a.createdAtMs) ? a.createdAtMs : 0));
    _auditLogs = dbLogs;
    try {
        localStorage.setItem('inventory_audit_logs', JSON.stringify(_auditLogs));
    } catch (e) { }

    renderAuditLogsTable(_auditLogs);
    renderDashboardRecentActivity();
}
window.loadAuditFromDB = loadAuditFromDB;
