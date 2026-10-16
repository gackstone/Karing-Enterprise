(function () {
    'use strict';

    const state = {
        products: [],
        cart: new Map(),
        searchTimer: null,
        taxRate: 0,
        page: 1,
        hasMore: true,
        isLoadingMore: false,
        totalProducts: 0
    };

    const els = {
        productSearch: document.getElementById('productSearch'),
        scanBarcodeBtn: document.getElementById('scanBarcodeBtn'),
        categoryFilter: document.getElementById('categoryFilter'),
        productGrid: document.getElementById('productGrid'),
        cartList: document.getElementById('cartList'),
        cartCount: document.getElementById('cartCount'),
        clearCartBtn: document.getElementById('clearCartBtn'),
        globalDiscount: document.getElementById('globalDiscount'),
        customerName: document.getElementById('customerName'),
        mpesaPhone: document.getElementById('mpesaPhone'),
        subtotalAmount: document.getElementById('subtotalAmount'),
        discountAmount: document.getElementById('discountAmount'),
        taxAmount: document.getElementById('taxAmount'),
        totalAmount: document.getElementById('totalAmount'),
        cashCheckoutBtn: document.getElementById('cashCheckoutBtn'),
        cardCheckoutBtn: document.getElementById('cardCheckoutBtn'),
        mpesaCheckoutBtn: document.getElementById('mpesaCheckoutBtn'),
        checkoutAlert: document.getElementById('checkoutAlert')
    };

    // Maps normalized key (trimmed lowercase) -> { label: string, rawValues: Set<string> }
    const categoryGroups = new Map();

    function chooseDisplayCategoryLabel(existingLabel, candidateTrimmed) {
        if (!existingLabel) return candidateTrimmed;
        const existingUpperWords = (existingLabel.match(/\b[A-Z]/g) || []).length;
        const candidateUpperWords = (candidateTrimmed.match(/\b[A-Z]/g) || []).length;
        return candidateUpperWords > existingUpperWords ? candidateTrimmed : existingLabel;
    }

    function renderCategoryOptions(rawCategoryNames) {
        if (!els.categoryFilter) return;
        const previousKey = String(els.categoryFilter.value || '').trim().toLowerCase();

        (rawCategoryNames || []).forEach((raw) => {
            if (raw === null || raw === undefined) return;
            const rawStr = String(raw);
            const trimmed = rawStr.trim();
            if (!trimmed) return;

            const key = trimmed.toLowerCase();
            let group = categoryGroups.get(key);
            if (!group) {
                group = { label: trimmed, rawValues: new Set() };
                categoryGroups.set(key, group);
            } else {
                group.label = chooseDisplayCategoryLabel(group.label, trimmed);
            }
            group.rawValues.add(rawStr);
        });

        const sortedGroups = Array.from(categoryGroups.entries())
            .sort((a, b) => a[1].label.localeCompare(b[1].label, undefined, { sensitivity: 'base' }));

        els.categoryFilter.innerHTML = '<option value="">All Categories</option>' +
            sortedGroups.map(([, group]) => `<option value="${escapeHtml(group.label)}">${escapeHtml(group.label)}</option>`).join('');

        if (previousKey && categoryGroups.has(previousKey)) {
            els.categoryFilter.value = categoryGroups.get(previousKey).label;
        } else {
            els.categoryFilter.value = '';
        }
    }

    if (els.categoryFilter) {
        const initialOptions = Array.from(els.categoryFilter.options || [])
            .map((opt) => opt.value)
            .filter(Boolean);
        renderCategoryOptions(initialOptions);
    }

    function money(amount) {
        return window.KaringLayout.money(amount);
    }

    function escapeHtml(value) {
        return window.KaringLayout.escapeHtml(value);
    }

    function showAlert(type, message, isHtml = false) {
        if (!els.checkoutAlert) return;
        els.checkoutAlert.className = `alert alert-${type} mt-3 mb-0`;
        if (isHtml) {
            els.checkoutAlert.innerHTML = message;
        } else {
            els.checkoutAlert.textContent = message;
        }
    }

    function hideAlert() {
        if (!els.checkoutAlert) return;
        els.checkoutAlert.className = 'alert mt-3 mb-0 d-none';
        els.checkoutAlert.textContent = '';
    }

    function normalizeKenyanPhone(phone) {
        let digits = String(phone || '').replace(/\D/g, '');
        if (digits.length === 10 && digits.startsWith('0')) {
            digits = `254${digits.slice(1)}`;
        }
        if (digits.length === 9 && (digits.startsWith('7') || digits.startsWith('1'))) {
            digits = `254${digits}`;
        }
        return /^254(7|1)\d{8}$/.test(digits) ? digits : null;
    }

    async function loadCategories() {
        if (!els.categoryFilter) return;
        try {
            const res = await window.KaringApi.getEntityList('categories');
            const categories = res.rows || [];
            if (categories.length > 0) {
                renderCategoryOptions(categories.map((c) => c.name));
            }
        } catch (e) {}
    }

    function renderSkeletonGrid(count = 12) {
        if (!els.productGrid) return;
        els.productGrid.innerHTML = Array.from({ length: count }).map(() => `
            <div class="product-card-skeleton" aria-hidden="true">
                <div class="skeleton-shimmer skeleton-thumb"></div>
                <div class="skeleton-shimmer skeleton-title-1"></div>
                <div class="skeleton-shimmer skeleton-title-2"></div>
                <div class="skeleton-shimmer skeleton-price"></div>
            </div>
        `).join('');
    }

    function createProductCardHtml(product) {
        const hasImage = Boolean(product.image_url && String(product.image_url).trim());
        const imgHtml = hasImage
            ? `<div class="product-card-img-wrap" aria-hidden="true"><img src="${escapeHtml(product.image_url)}" alt="${escapeHtml(product.name)}" class="product-card-thumb" loading="lazy" decoding="async" onerror="this.onerror=null; this.closest('.product-card-img-wrap').classList.add('is-fallback'); this.closest('.product-card-img-wrap').innerHTML='<i class=\\\'bi bi-box-seam\\\'></i>';"></div>`
            : `<div class="product-card-img-wrap is-fallback" aria-hidden="true"><i class="bi bi-box-seam"></i></div>`;

        return `
            <button class="product-card text-start" type="button" data-product-id="${product.id}" title="${escapeHtml(product.name)}">
                ${imgHtml}
                <div class="product-name">${escapeHtml(product.name)}</div>
                <div class="product-price">${money(product.price)}</div>
            </button>
        `;
    }

    function renderProducts() {
        if (!els.productGrid) return;
        if (!state.products.length) {
            els.productGrid.innerHTML = `
                <div class="empty-state">
                    <div>
                        <i class="bi bi-search fs-1 d-block mb-2"></i>
                        No matching products found.
                    </div>
                </div>
            `;
            return;
        }

        const cardsHtml = state.products.map(createProductCardHtml).join('');
        const sentinelHtml = state.hasMore
            ? `<div id="productGridSentinel" class="product-grid-sentinel"><span class="spinner-border spinner-border-sm me-2 text-success"></span> Loading more items...</div>`
            : '';
        els.productGrid.innerHTML = cardsHtml + sentinelHtml;
    }

    function appendProductsToGrid(newItems) {
        if (!els.productGrid || !newItems.length) return;
        const sentinel = document.getElementById('productGridSentinel');
        if (sentinel) sentinel.remove();

        const html = newItems.map(createProductCardHtml).join('');
        els.productGrid.insertAdjacentHTML('beforeend', html);

        if (state.hasMore) {
            els.productGrid.insertAdjacentHTML('beforeend', `<div id="productGridSentinel" class="product-grid-sentinel"><span class="spinner-border spinner-border-sm me-2 text-success"></span> Loading more items...</div>`);
        }
    }

    async function loadProducts(options = {}) {
        if (!els.productGrid) return;
        const { reset = true, background = false } = options;
        const q = els.productSearch ? els.productSearch.value.trim() : '';
        const category = els.categoryFilter ? els.categoryFilter.value : '';

        if (reset) {
            state.page = 1;
            state.hasMore = true;
        }

        // Stale-While-Revalidate: show local cache immediately on clean load
        if (reset && !background && !q && !category && (!state.products || !state.products.length)) {
            try {
                if (window.KaringProductStore) {
                    const cached = await window.KaringProductStore.getAll();
                    if (cached && cached.length > 0) {
                        state.products = cached;
                        renderProducts();
                        renderCategoryOptions(cached.map((p) => p.category));
                    }
                }
            } catch (e) {}
        }

        // Show skeleton layout if nothing displayed yet
        if (reset && (!state.products || !state.products.length)) {
            renderSkeletonGrid(12);
        }

        try {
            const storedEtag = (!q && !category && state.page === 1)
                ? (localStorage.getItem('bizzflow_pos_products_etag') || null)
                : null;

            const catKey = String(category || '').trim().toLowerCase();
            const group = catKey ? categoryGroups.get(catKey) : null;
            const rawCategories = group ? Array.from(group.rawValues) : (category ? [category] : []);

            let data;
            if (rawCategories.length <= 1) {
                data = await window.KaringApi.searchProducts(
                    q,
                    rawCategories[0] || '',
                    state.page,
                    50,
                    storedEtag
                );
            } else {
                const responses = await Promise.all(
                    rawCategories.map((rawCat) => window.KaringApi.searchProducts(q, rawCat, state.page, 50))
                );
                const seenIds = new Set();
                const combined = [];
                responses.forEach((res) => {
                    (res.products || []).forEach((p) => {
                        if (!seenIds.has(p.id)) {
                            seenIds.add(p.id);
                            combined.push(p);
                        }
                    });
                });
                combined.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' }));
                data = { products: combined, total: combined.length, has_more: false };
            }

            // HTTP 304 Not Modified: cache is fully up to date, keep rendered UI without jump
            if (data && data.notModified) {
                return;
            }

            const products = data.products || [];
            state.totalProducts = data.total || products.length;
            state.hasMore = Boolean(data.has_more);

            if (reset) {
                state.products = products;
                renderProducts();
            } else {
                const existingIds = new Set(state.products.map((p) => p.id));
                const newItems = [];
                products.forEach((p) => {
                    if (!existingIds.has(p.id)) {
                        existingIds.add(p.id);
                        state.products.push(p);
                        newItems.push(p);
                    }
                });
                appendProductsToGrid(newItems);
            }

            if (!category && products.length > 0) {
                renderCategoryOptions(state.products.map((p) => p.category));
            }

            // Update persistent cache
            if (!q && !category && window.KaringProductStore) {
                window.KaringProductStore.saveAll(products, data.__etag || '');
            }
        } catch (error) {
            if (!state.products.length) {
                els.productGrid.innerHTML = `
                    <div class="empty-state">
                        <div>
                            <i class="bi bi-exclamation-triangle fs-1 d-block mb-2"></i>
                            ${escapeHtml(error.message)}
                        </div>
                    </div>
                `;
            }
        }
    }

    async function loadNextPage() {
        if (state.isLoadingMore || !state.hasMore) return;
        state.isLoadingMore = true;
        state.page += 1;

        try {
            const q = els.productSearch ? els.productSearch.value.trim() : '';
            const category = els.categoryFilter ? els.categoryFilter.value : '';

            const data = await window.KaringApi.searchProducts(q, category, state.page, 50);
            const products = data.products || [];
            state.hasMore = Boolean(data.has_more);

            if (products.length > 0) {
                const existingIds = new Set(state.products.map((p) => p.id));
                const newItems = [];
                products.forEach((p) => {
                    if (!existingIds.has(p.id)) {
                        existingIds.add(p.id);
                        state.products.push(p);
                        newItems.push(p);
                    }
                });
                appendProductsToGrid(newItems);

                if (!q && !category && window.KaringProductStore) {
                    window.KaringProductStore.saveAll(products);
                }
            } else {
                state.hasMore = false;
                const sentinel = document.getElementById('productGridSentinel');
                if (sentinel) sentinel.remove();
            }
        } catch (e) {
            state.hasMore = false;
            const sentinel = document.getElementById('productGridSentinel');
            if (sentinel) sentinel.remove();
        } finally {
            state.isLoadingMore = false;
        }
    }


    function addToCart(productId) {
        const product = state.products.find((item) => String(item.id) === String(productId));

        if (!product) return;

        const existing = state.cart.get(product.id);
        const nextQuantity = existing ? Number((existing.quantity + 1).toFixed(4)) : 1;

        if (nextQuantity > Number(product.stock)) {
            showAlert('warning', 'Not enough stock available for this product.');
            return;
        }

        state.cart.set(product.id, {
            id: product.id,
            sku: product.sku,
            name: product.name,
            price: Number(product.price),
            stock: Number(product.stock),
            quantity: nextQuantity,
            discount: existing ? existing.discount : 0
        });

        hideAlert();
        renderCart();
    }

    function updateCartQuantity(productId, quantity) {
        const item = state.cart.get(Number(productId));
        if (!item) return;

        const rawQty = Number(quantity);
        if (isNaN(rawQty) || rawQty <= 0) return;
        const safeQuantity = Number(Math.min(Math.max(0.001, rawQty), item.stock).toFixed(4));
        item.quantity = safeQuantity;
        state.cart.set(item.id, item);
        renderCart();
    }

    function removeFromCart(productId) {
        state.cart.delete(Number(productId));
        renderCart();
    }

    function getTotals() {
        const subtotal = Array.from(state.cart.values()).reduce((sum, item) => {
            return sum + (item.price * item.quantity);
        }, 0);
        const discount = Math.min(Number(els.globalDiscount ? els.globalDiscount.value || 0 : 0), subtotal);
        const taxable = Math.max(subtotal - discount, 0);
        const tax = taxable * state.taxRate;
        const total = taxable + tax;

        return { subtotal, discount, tax, total };
    }

    function renderCart() {
        if (!els.cartList) return;
        const items = Array.from(state.cart.values());

        if (!items.length) {
            els.cartList.innerHTML = `
                <div class="empty-state">
                    <div>
                        <i class="bi bi-cart3 fs-1 d-block mb-2"></i>
                        Select products to begin a sale.
                    </div>
                </div>
            `;
            if (els.cartCount) els.cartCount.textContent = 'No items added';
        } else {
            els.cartList.innerHTML = items.map((item) => `
                <div class="cart-item" data-cart-id="${item.id}">
                    <div>
                        <div class="cart-item-name">${escapeHtml(item.name)}</div>
                        <div class="cart-item-meta">${money(item.price)} x ${item.quantity}</div>
                        <div class="cart-item-meta fw-bold">${money(item.price * item.quantity)}</div>
                    </div>
                    <div class="qty-control" aria-label="Quantity for ${escapeHtml(item.name)}">
                        <button type="button" data-qty-action="decrease">-</button>
                        <input type="number" min="0.001" step="any" max="${item.stock}" value="${item.quantity}" data-qty-input>
                        <button type="button" data-qty-action="increase">+</button>
                    </div>
                    <button type="button" class="remove-btn" data-remove-item aria-label="Remove ${escapeHtml(item.name)}">
                        <i class="bi bi-x-lg"></i>
                    </button>
                </div>
            `).join('');
            const count = Number(items.reduce((sum, item) => sum + item.quantity, 0).toFixed(4));
            if (els.cartCount) els.cartCount.textContent = `${count} item${count === 1 ? '' : 's'} in cart`;
        }

        const totals = getTotals();
        if (els.subtotalAmount) els.subtotalAmount.textContent = money(totals.subtotal);
        if (els.discountAmount) els.discountAmount.textContent = money(totals.discount);
        if (els.taxAmount) els.taxAmount.textContent = money(totals.tax);
        if (els.totalAmount) els.totalAmount.textContent = money(totals.total);
    }

    function deductLocalStock(items) {
        if (!Array.isArray(items)) return;
        items.forEach((item) => {
            const prodId = item.product_id || item.id;
            const qty = item.quantity || 1;
            if (window.KaringProductStore && typeof window.KaringProductStore.updateStock === 'function') {
                window.KaringProductStore.updateStock(prodId, qty);
            }
            const mem = state.products.find((p) => String(p.id) === String(prodId));
            if (mem) {
                mem.stock = Math.max(0, Number((mem.stock - qty).toFixed(4)));
                mem.in_stock = mem.stock > 0;
            }
        });
    }

    async function submitCheckout(paymentMethod) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            showAlert('warning', 'You are currently offline. Connect to the internet before completing a sale.');
            return;
        }

        const items = Array.from(state.cart.values());

        if (!items.length) {
            showAlert('warning', 'Add at least one product before checkout.');
            return;
        }

        if (paymentMethod === 'mpesa' && (!els.mpesaPhone || !els.mpesaPhone.value.trim())) {
            showAlert('warning', 'Enter the customer Mpesa phone number.');
            if (els.mpesaPhone) els.mpesaPhone.focus();
            return;
        }

        const payload = {
            customer_name: els.customerName ? (els.customerName.value.trim() || 'Walk-in customer') : 'Walk-in customer',
            payment_method: paymentMethod,
            mpesa_phone: els.mpesaPhone ? els.mpesaPhone.value.trim() : '',
            discount: Number(els.globalDiscount ? els.globalDiscount.value || 0 : 0),
            items: items.map((item) => ({
                product_id: item.id,
                sku: item.sku,
                name: item.name,
                price: item.price,
                quantity: item.quantity
            }))
        };

        setCheckoutLoading(true);
        hideAlert();

        try {
            const data = await window.KaringApi.submitCheckout(payload);

            // Immediately deduct local stock in IndexedDB and in-memory
            deductLocalStock(payload.items);

            if (paymentMethod !== 'mpesa') {
                state.cart.clear();
                if (els.globalDiscount) els.globalDiscount.value = '0';
                if (els.mpesaPhone) els.mpesaPhone.value = '';
                renderCart();
                
                const ticketRef = data.ticket_number || data.sale_reference;
                const saleMsg = `Sale completed! Ticket: ${ticketRef}.`;
                showAlert('success', saleMsg);
                if (els.checkoutAlert && data.sale_id) {
                    els.checkoutAlert.innerHTML = `
                        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
                            <span><i class="bi bi-check-circle-fill me-1"></i> ${escapeHtml(saleMsg)}</span>
                            <div class="d-flex gap-2">
                                <a href="/modules/receipts/receipt.html?sale_id=${data.sale_id}&auto_print=1" target="_blank" class="btn btn-sm btn-dark">
                                    <i class="bi bi-printer"></i> Print Receipt
                                </a>
                                <a href="/modules/receipts/receipt.html?sale_id=${data.sale_id}" target="_blank" class="btn btn-sm btn-outline-dark">
                                    <i class="bi bi-file-earmark-text"></i> View Ticket
                                </a>
                            </div>
                        </div>
                    `;
                }
            } else {
                showAlert('info', data.message || `Sale ${data.sale_reference} created. Sending STK Push...`);
            }
            return data;
        } catch (error) {
            showAlert('danger', error.message);
            throw error;
        } finally {
            setCheckoutLoading(false);
        }
    }

    function setCheckoutLoading(isLoading) {
        window.__karingCheckoutInProgress = Boolean(isLoading);
        if (els.cashCheckoutBtn) {
            els.cashCheckoutBtn.disabled = isLoading;
            els.cashCheckoutBtn.innerHTML = isLoading
                ? '<span class="spinner-border spinner-border-sm"></span> Processing'
                : '<i class="bi bi-cash-stack"></i> Cash';
        }
        if (els.cardCheckoutBtn) {
            els.cardCheckoutBtn.disabled = isLoading;
            els.cardCheckoutBtn.innerHTML = isLoading
                ? '<span class="spinner-border spinner-border-sm"></span> Processing'
                : '<i class="bi bi-credit-card"></i> Card';
        }
        if (els.mpesaCheckoutBtn) {
            els.mpesaCheckoutBtn.disabled = isLoading;
            els.mpesaCheckoutBtn.innerHTML = isLoading
                ? '<span class="spinner-border spinner-border-sm"></span> Processing'
                : '<i class="bi bi-phone"></i> M-PESA';
        }
    }

    function onMpesaPaymentSuccess(saleId, receiptNumber) {
        if (state.cart.size > 0) {
            state.cart.clear();
            if (els.globalDiscount) els.globalDiscount.value = '0';
            if (els.mpesaPhone) els.mpesaPhone.value = '';
            renderCart();
        }

        const msg = `Payment Successful. Receipt: ${receiptNumber || 'M-PESA confirmed'}`;
        showAlert('success', `
            <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
                <span><i class="bi bi-check-circle-fill me-1"></i> ${escapeHtml(msg)}</span>
                <div class="d-flex gap-2">
                    <a href="/modules/receipts/receipt.html?sale_id=${saleId}&auto_print=1" target="_blank" class="btn btn-sm btn-dark">
                        <i class="bi bi-printer"></i> Print Receipt
                    </a>
                    <a href="/modules/receipts/receipt.html?sale_id=${saleId}" target="_blank" class="btn btn-sm btn-outline-dark">
                        <i class="bi bi-file-earmark-text"></i> View Ticket
                    </a>
                </div>
            </div>
        `, true);

        try {
            window.open(`/modules/receipts/receipt.html?sale_id=${saleId}`, '_blank');
        } catch (e) {
            // Popup blocked by browser; buttons are available in alert
        }
    }

    function renderTimeoutActions(saleId, checkoutRequestId) {
        showAlert('warning', `
            <div class="d-flex flex-column gap-2">
                <div>
                    <i class="bi bi-clock-history me-1"></i>
                    <strong>Payment confirmation timed out.</strong> The customer may still be entering their PIN.
                </div>
                <div class="d-flex gap-2 flex-wrap mt-1">
                    <button type="button" class="btn btn-sm btn-primary" id="btnCheckMpesaStatus">
                        <i class="bi bi-arrow-repeat"></i> Check payment status
                    </button>
                    <button type="button" class="btn btn-sm btn-outline-secondary" id="btnRetryMpesaStk">
                        <i class="bi bi-phone"></i> Retry STK push
                    </button>
                </div>
            </div>
        `, true);

        const checkBtn = document.getElementById('btnCheckMpesaStatus');
        if (checkBtn) {
            checkBtn.addEventListener('click', async () => {
                checkBtn.disabled = true;
                checkBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Checking...';
                try {
                    const data = await window.KaringApi.checkMpesaStatus(saleId, checkoutRequestId);
                    if (data.status === 'success') {
                        onMpesaPaymentSuccess(saleId, data.receipt_number);
                    } else if (data.status === 'cancelled') {
                        showAlert('warning', 'Payment cancelled by customer.');
                    } else if (data.status === 'failed') {
                        showAlert('danger', data.result_description || 'Payment Failed.');
                    } else {
                        renderTimeoutActions(saleId, checkoutRequestId);
                    }
                } catch (err) {
                    showAlert('danger', `Status check error: ${err.message}`);
                }
            });
        }

        const retryBtn = document.getElementById('btnRetryMpesaStk');
        if (retryBtn) {
            retryBtn.addEventListener('click', async () => {
                retryBtn.disabled = true;
                setCheckoutLoading(true);
                try {
                    const res = await sendMpesaStk(saleId);
                    if (res && res.success) {
                        onMpesaPaymentSuccess(saleId, res.receipt);
                    }
                } catch (err) {
                    showAlert('danger', err.message || 'Retry failed.');
                } finally {
                    setCheckoutLoading(false);
                }
            });
        }
    }

    async function sendMpesaStk(saleId, totalAmount = null) {
        const phone = els.mpesaPhone ? els.mpesaPhone.value.trim() : '';
        if (!phone) {
            showAlert('warning', 'Enter the customer M-PESA phone number.');
            if (els.mpesaPhone) els.mpesaPhone.focus();
            return { success: false };
        }

        const totals = getTotals();
        const rawTotal = (totalAmount !== null && totalAmount !== undefined) ? totalAmount : totals.total;
        const roundedAmount = Math.max(1, Math.ceil(Number(rawTotal) || 1));

        showAlert('info', `
            <div class="d-flex align-items-center gap-2">
                <span class="spinner-border spinner-border-sm" role="status"></span>
                <span>Initiating M-PESA STK Push for KSh ${roundedAmount.toLocaleString()} to ${escapeHtml(phone)}...</span>
            </div>
        `, true);

        let data;
        try {
            data = await window.KaringApi.initiateMpesaStk(saleId, phone, roundedAmount);
        } catch (err) {
            const serverMsg = err.message || 'M-PESA STK Push failed to initiate.';
            showAlert('danger', `
                <div class="d-flex align-items-start gap-2">
                    <i class="bi bi-exclamation-octagon-fill text-danger fs-5 mt-1"></i>
                    <div>
                        <strong>M-PESA Error:</strong> ${escapeHtml(serverMsg)}
                    </div>
                </div>
            `, true);
            return { success: false, error: serverMsg };
        }

        showAlert('info', `
            <div class="d-flex align-items-center gap-2">
                <span class="spinner-border spinner-border-sm" role="status"></span>
                <span>Prompt sent. Awaiting PIN on customer's phone...</span>
            </div>
        `, true);

        return await pollMpesaStatus(saleId, data.checkout_request_id);
    }

    async function pollMpesaStatus(saleId, checkoutRequestId) {
        const startedAt = Date.now();
        const timeoutMs = 60000; // 60 seconds
        const intervalMs = 2500; // 2.5 seconds (2-3s interval)

        return new Promise((resolve) => {
            const timer = setInterval(async () => {
                try {
                    const elapsed = Date.now() - startedAt;
                    const remainingSecs = Math.max(0, Math.ceil((timeoutMs - elapsed) / 1000));

                    showAlert('info', `
                        <div class="d-flex align-items-center gap-2">
                            <span class="spinner-border spinner-border-sm" role="status"></span>
                            <span>Awaiting customer PIN confirmation... (${remainingSecs}s)</span>
                        </div>
                    `, true);

                    const data = await window.KaringApi.checkMpesaStatus(saleId, checkoutRequestId);

                    if (data.status === 'success' || data.payment_status === 'paid') {
                        clearInterval(timer);
                        const receiptNumber = data.receipt_number || data.receipt || 'Confirmed';
                        showAlert('success', `
                            <div class="d-flex align-items-center gap-2">
                                <i class="bi bi-check-circle-fill text-success fs-5"></i>
                                <span><strong>Payment received!</strong> Receipt: ${escapeHtml(receiptNumber)}</span>
                            </div>
                        `, true);
                        onMpesaPaymentSuccess(saleId, receiptNumber);
                        resolve({ success: true, receipt: receiptNumber, data });
                    } else if (data.status === 'cancelled') {
                        clearInterval(timer);
                        showAlert('danger', `
                            <div class="d-flex align-items-center gap-2">
                                <i class="bi bi-x-circle-fill text-danger fs-5"></i>
                                <span><strong>Payment failed / cancelled:</strong> Customer cancelled the transaction on their phone.</span>
                            </div>
                        `, true);
                        resolve({ success: false, status: 'cancelled' });
                    } else if (data.status === 'failed') {
                        clearInterval(timer);
                        const desc = data.result_description || 'Payment was declined or failed.';
                        showAlert('danger', `
                            <div class="d-flex align-items-center gap-2">
                                <i class="bi bi-x-circle-fill text-danger fs-5"></i>
                                <span><strong>Payment failed:</strong> ${escapeHtml(desc)}</span>
                            </div>
                        `, true);
                        resolve({ success: false, status: 'failed' });
                    } else if (elapsed >= timeoutMs) {
                        clearInterval(timer);
                        renderTimeoutActions(saleId, checkoutRequestId);
                        resolve({ success: false, status: 'timeout' });
                    }
                } catch (error) {
                    if (Date.now() - startedAt >= timeoutMs) {
                        clearInterval(timer);
                        renderTimeoutActions(saleId, checkoutRequestId);
                        resolve({ success: false, status: 'timeout', error });
                    }
                }
            }, intervalMs);
        });
    }

    function getPosSettings() {
        if (window.KaringApi && typeof window.KaringApi.getStoredSettings === 'function') {
            return window.KaringApi.getStoredSettings() || {};
        }
        return {};
    }

    function normalizeBarcodeInput(rawCode) {
        let code = String(rawCode || '')
            .replace(/[\x00-\x1F\x7F]/g, '')
            .replace(/^\][A-Za-z][0-9]/, '')
            .trim();

        const cfg = getPosSettings();
        const prefix = String(cfg.scan_strip_prefix || '').trim();
        if (prefix && code.startsWith(prefix) && code.length > prefix.length) {
            code = code.slice(prefix.length).trim();
        }
        return code;
    }

    const scanQueue = [];
    let isProcessingScanQueue = false;

    async function processScanQueue() {
        if (isProcessingScanQueue) return;
        isProcessingScanQueue = true;

        while (scanQueue.length > 0) {
            const { code, source } = scanQueue.shift();
            await executeSingleBarcodeScan(code, source);
        }

        isProcessingScanQueue = false;
    }

    async function executeSingleBarcodeScan(code, source) {
        const cfg = getPosSettings();
        if (cfg.scan_enabled === false) {
            showAlert('warning', 'Barcode scanning is currently disabled in Settings.');
            return;
        }

        try {
            // Instant exact-match lookup against local cache (<10ms)
            let product = null;
            if (window.KaringProductStore && typeof window.KaringProductStore.findByBarcodeOrSku === 'function') {
                product = await window.KaringProductStore.findByBarcodeOrSku(code);
            }
            if (!product) {
                const norm = String(code).trim().toLowerCase();
                product = state.products.find((item) => 
                    (item.barcode && String(item.barcode).trim().toLowerCase() === norm) ||
                    (item.sku && String(item.sku).trim().toLowerCase() === norm)
                );
            }

            // Fall back to network if not in local store
            if (!product) {
                const res = await window.KaringApi.findProductByBarcode(code);
                product = res.product || (Array.isArray(res.products) && res.products.length > 0 ? res.products[0] : null);

                if (!product) {
                    if (res.inactive_product && res.inactive_product.name) {
                        showAlert('warning', `Product "${res.inactive_product.name}" (${res.inactive_product.sku}) is currently inactive.`);
                        return;
                    }
                    showAlert('warning', `No product found for barcode "${code}"`);
                    return;
                }
            }

            if (!product.in_stock || Number(product.stock) <= 0) {
                showAlert('warning', `${product.name} is out of stock.`);
                return;
            }

            const existingIdx = state.products.findIndex((item) => String(item.id) === String(product.id));
            if (existingIdx >= 0) {
                state.products[existingIdx] = product;
            } else {
                state.products.push(product);
            }

            if (source === 'hardware' && window.KaringScanner && typeof window.KaringScanner.playBeep === 'function') {
                window.KaringScanner.playBeep();
            }

            const existingCartItem = state.cart.get(product.id);
            if (existingCartItem && cfg.scan_duplicate_action === 'prompt') {
                const qtyInput = prompt(`"${product.name}" is already in the cart (Current Qty: ${existingCartItem.quantity}, Stock: ${product.stock}). Enter new quantity:`, String(Number((existingCartItem.quantity + 1).toFixed(4))));
                if (qtyInput !== null) {
                    const parsedQty = Number(qtyInput);
                    if (!isNaN(parsedQty) && parsedQty > 0) {
                        if (parsedQty > Number(product.stock)) {
                            showAlert('warning', 'Not enough stock available for this product.');
                        } else {
                            updateCartQuantity(product.id, parsedQty);
                            hideAlert();
                        }
                    }
                }
            } else {
                addToCart(product.id);
            }

            if (els.cartList) {
                const rowEl = els.cartList.querySelector(`[data-cart-id="${product.id}"]`);
                if (rowEl && typeof rowEl.scrollIntoView === 'function') {
                    rowEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                }
            }
        } catch (err) {
            showAlert('danger', err.message || 'Error looking up barcode.');
        }
    }

    function handleBarcodeScan(rawCode, source = 'manual') {
        const code = normalizeBarcodeInput(rawCode);
        if (!code) return Promise.resolve();

        scanQueue.push({ code, source });
        return processScanQueue();
    }

    if (els.productSearch) {
        els.productSearch.addEventListener('input', () => {
            clearTimeout(state.searchTimer);
            state.searchTimer = setTimeout(loadProducts, 250);
        });

        els.productSearch.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                const val = normalizeBarcodeInput(els.productSearch.value);
                if (!val) return;

                const isNumericBarcode = /^\d{6,18}$/.test(val);
                const exactLoadedMatch = state.products.find(
                    (p) => (p.barcode && String(p.barcode).toLowerCase() === val.toLowerCase()) ||
                           (p.sku && String(p.sku).toLowerCase() === val.toLowerCase())
                );
                const isCodePattern = /^[A-Za-z0-9\-_.]{3,32}$/.test(val) && !/\s/.test(val);

                if (isNumericBarcode || exactLoadedMatch || (isCodePattern && state.products.length <= 1)) {
                    event.preventDefault();
                    clearTimeout(state.searchTimer);
                    els.productSearch.value = '';
                    handleBarcodeScan(val, 'search');
                    loadProducts();
                }
            }
        });
    }

    if (els.scanBarcodeBtn) {
        els.scanBarcodeBtn.addEventListener('click', () => {
            const cfg = getPosSettings();
            if (cfg.scan_enabled === false || cfg.scan_camera_enabled === false) {
                showAlert('warning', 'Camera barcode scanning is currently disabled in Settings.');
                return;
            }
            if (window.KaringScanner && typeof window.KaringScanner.open === 'function') {
                window.KaringScanner.open({
                    mode: cfg.scan_mode === 'single' ? 'single' : 'continuous',
                    onDetect: (code) => {
                        handleBarcodeScan(code, 'camera');
                    }
                });
            }
        });
    }

    // USB / Bluetooth hardware barcode scanner listener (supports Enter & Tab suffixes and configurable keystroke interval)
    let hwScanBuffer = '';
    let hwLastKeyTime = 0;
    let hwBufferResetTimer = null;

    function resetHwScanBuffer() {
        hwScanBuffer = '';
        hwLastKeyTime = 0;
        if (hwBufferResetTimer) {
            clearTimeout(hwBufferResetTimer);
            hwBufferResetTimer = null;
        }
    }

    document.addEventListener('keydown', (event) => {
        if (window.KaringScanner && typeof window.KaringScanner.isOpen === 'function' && window.KaringScanner.isOpen()) {
            return;
        }

        const cfg = getPosSettings();
        if (cfg.scan_enabled === false || cfg.scan_hw_enabled === false) {
            return;
        }

        const active = document.activeElement;
        const isProtectedInput = active && (
            active === els.globalDiscount ||
            active === els.mpesaPhone ||
            active === els.customerName ||
            (active.matches && active.matches('[data-qty-input]'))
        );

        if (isProtectedInput) {
            resetHwScanBuffer();
            return;
        }

        const thresholdMs = Math.min(Math.max(Number(cfg.scan_threshold_ms) || 50, 15), 200);
        const suffixMode = String(cfg.scan_suffix || 'both').toLowerCase();
        const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        const delta = hwLastKeyTime ? (now - hwLastKeyTime) : 0;

        const isTerminatorKey =
            (event.key === 'Enter' && suffixMode !== 'tab') ||
            (event.key === 'Tab' && suffixMode !== 'enter');

        if (isTerminatorKey) {
            if (hwScanBuffer.length >= 3 && delta > 0 && delta <= thresholdMs) {
                const scannedCode = normalizeBarcodeInput(hwScanBuffer);
                resetHwScanBuffer();
                if (scannedCode) {
                    event.preventDefault();
                    event.stopPropagation();
                    clearTimeout(state.searchTimer);
                    if (active === els.productSearch && els.productSearch) {
                        els.productSearch.value = '';
                        loadProducts();
                    }
                    handleBarcodeScan(scannedCode, 'hardware');
                }
                return;
            }
            resetHwScanBuffer();
            return;
        }

        if (event.key && event.key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
            if (active === els.categoryFilter && (/^\d$/.test(event.key) || (delta > 0 && delta <= thresholdMs))) {
                event.preventDefault();
            }
            if (hwScanBuffer.length === 0 || (delta > 0 && delta <= thresholdMs)) {
                hwScanBuffer += event.key;
            } else {
                hwScanBuffer = event.key;
            }
            hwLastKeyTime = now;
            if (hwBufferResetTimer) clearTimeout(hwBufferResetTimer);
            hwBufferResetTimer = setTimeout(() => {
                hwScanBuffer = '';
                hwLastKeyTime = 0;
                hwBufferResetTimer = null;
            }, thresholdMs * 3);
        } else if (event.key !== 'Shift' && event.key !== 'CapsLock') {
            resetHwScanBuffer();
        }
    }, true);

    if (els.categoryFilter) {
        els.categoryFilter.addEventListener('change', () => loadProducts({ reset: true }));
    }

    if (els.productGrid) {
        els.productGrid.addEventListener('click', (event) => {
            const card = event.target.closest('[data-product-id]');
            if (card) {
                addToCart(card.dataset.productId);
            }
        });

        // Infinite scroll listener
        els.productGrid.addEventListener('scroll', () => {
            const { scrollTop, scrollHeight, clientHeight } = els.productGrid;
            if (scrollHeight - scrollTop - clientHeight < 240) {
                loadNextPage();
            }
        }, { passive: true });
    }

    if (els.cartList) {
        els.cartList.addEventListener('click', (event) => {
            const itemEl = event.target.closest('[data-cart-id]');
            if (!itemEl) return;

            const productId = Number(itemEl.dataset.cartId);
            const item = state.cart.get(productId);

            if (event.target.closest('[data-remove-item]')) {
                removeFromCart(productId);
                return;
            }

            const action = event.target.dataset.qtyAction;
            if (action === 'increase') {
                updateCartQuantity(productId, Number((item.quantity + 0.25).toFixed(4)));
            }
            if (action === 'decrease') {
                updateCartQuantity(productId, Number((item.quantity - 0.25).toFixed(4)));
            }
        });

        els.cartList.addEventListener('change', (event) => {
            if (!event.target.matches('[data-qty-input]')) return;
            const itemEl = event.target.closest('[data-cart-id]');
            updateCartQuantity(Number(itemEl.dataset.cartId), Number(event.target.value));
        });
    }

    if (els.globalDiscount) {
        els.globalDiscount.addEventListener('input', renderCart);
    }

    if (els.clearCartBtn) {
        els.clearCartBtn.addEventListener('click', () => {
            state.cart.clear();
            renderCart();
            hideAlert();
        });
    }

    if (els.cashCheckoutBtn) els.cashCheckoutBtn.addEventListener('click', () => submitCheckout('cash').catch(() => {}));
    if (els.cardCheckoutBtn) els.cardCheckoutBtn.addEventListener('click', () => submitCheckout('card').catch(() => {}));
    if (els.mpesaCheckoutBtn) {
        els.mpesaCheckoutBtn.addEventListener('click', async () => {
            const rawPhone = els.mpesaPhone ? els.mpesaPhone.value.trim() : '';
            if (!rawPhone) {
                showAlert('warning', 'Enter the customer M-PESA phone number.');
                if (els.mpesaPhone) els.mpesaPhone.focus();
                return;
            }

            setCheckoutLoading(true);
            try {
                const checkout = await submitCheckout('mpesa');
                if (!checkout || !checkout.sale_id) return;
                const res = await sendMpesaStk(checkout.sale_id, checkout.total);
                if (res && res.success) {
                    onMpesaPaymentSuccess(checkout.sale_id, res.receipt);
                }
            } catch (error) {
                const serverMsg = error.message || 'M-PESA payment could not be completed.';
                showAlert('danger', `
                    <div class="d-flex align-items-start gap-2">
                        <i class="bi bi-exclamation-octagon-fill text-danger fs-5 mt-1"></i>
                        <div>
                            <strong>M-PESA Error:</strong> ${escapeHtml(serverMsg)}
                        </div>
                    </div>
                `, true);
            } finally {
                setCheckoutLoading(false);
            }
        });
    }

    window.KaringLayout.init({ allowedRoles: ['super_admin', 'admin', 'cashier'] });
    // Parallel loading of categories and products
    Promise.all([
        loadCategories(),
        loadProducts({ reset: true })
    ]);
    renderCart();
})();
