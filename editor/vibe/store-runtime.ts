/**
 * @fileoverview Zero-dependency client-side shopping cart & checkout handoff
 * runtime emitted as `assets/likha-store.js` when a site enables the Storefront
 * cart drawer.
 *
 * Security invariants:
 * - Zero backend, zero PCI card fields, zero `innerHTML`/`eval`/`Function`.
 * - Persists cart items in browser `localStorage` only.
 * - Submits PayPal multi-item cart via standard POST form (`cmd=_cart&upload=1`),
 *   Shopify via `/cart/{variant}:{qty}` permalink, or WhatsApp/`mailto:` order request.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.
import type { StoreData } from './shared/store-data'

/** Lightweight CSS appended to exported sites when Storefront cart is active. */
export const LIKHA_STORE_CSS = [
  '.likha-cart-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.5);z-index:80;display:flex;justify-content:flex-end}',
  '.likha-cart-backdrop[hidden]{display:none}',
  '.likha-cart-drawer{width:min(400px,100vw);height:100%;background:#fff;color:#0f172a;display:flex;flex-direction:column;padding:20px;box-shadow:-8px 0 32px rgba(15,23,42,.2);overflow:auto}',
  '.likha-cart-head{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:12px}',
  '.likha-cart-list{flex:1;display:grid;gap:12px;align-content:start;padding:16px 0}',
  '.likha-cart-row{display:flex;justify-content:space-between;align-items:center;gap:10px;border-bottom:1px solid #f1f5f9;padding-bottom:10px}',
  '.likha-cart-qty{display:inline-flex;align-items:center;gap:6px}',
  '.likha-cart-qty button{width:26px;height:26px;border:1px solid #cbd5e1;background:#f8fafc;border-radius:6px;cursor:pointer}',
  '.likha-cart-foot{border-top:1px solid #e2e8f0;padding-top:14px;display:grid;gap:10px}',
  '.likha-cart-total{display:flex;justify-content:space-between;font-weight:700;font-size:1.05rem}',
  '.likha-cart-msg{font-size:.82rem;color:#b91c1c;margin:0}',
].join('\n')

/** Builds the `assets/likha-store.js` script configured with non-secret store settings. */
export function buildStoreRuntimeJs(store: StoreData): string {
  const safeCfg = JSON.stringify({
    storeName: store.storeName,
    currency: store.currency,
    checkoutMode: store.checkoutMode,
    paypalBusiness: store.checkoutConfig.paypalBusiness || '',
    paypalSandbox: Boolean(store.checkoutConfig.paypalSandbox),
    shopifyDomain: (store.checkoutConfig.shopifyDomain || '').replace(/^https?:\/\//i, '').replace(/\/.*$/, ''),
    orderEmail: store.checkoutConfig.orderEmail || '',
    whatsappPhone: store.checkoutConfig.whatsappPhone || '',
  })

  return `/* Likha Web — Zero-Backend Storefront Cart Runtime (AGPL-3.0-only, $0 static) */
(function () {
  var CFG = ${safeCfg};
  var KEY = 'likha-cart-v1:' + (location.hostname || 'local');
  var SYMBOLS = { USD: '$', PHP: '₱', EUR: '€', GBP: '£', SGD: 'S$', AUD: 'A$', CAD: 'C$', JPY: '¥' };

  function fmt(cents) {
    var s = SYMBOLS[CFG.currency] || '$';
    var n = Math.max(0, Math.round(cents || 0));
    return CFG.currency === 'JPY' ? (s + Math.round(n / 100)) : (s + (n / 100).toFixed(2));
  }

  function readCart() {
    try {
      var raw = localStorage.getItem(KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }

  function writeCart(items) {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) { /* quota fallback */ }
    updateBadges(items);
  }

  function updateBadges(items) {
    var count = 0;
    for (var i = 0; i < items.length; i++) count += (items[i].qty || 0);
    var nodes = document.querySelectorAll('[data-likha-cart-count]');
    for (var j = 0; j < nodes.length; j++) nodes[j].textContent = String(count);
  }

  function addItem(entry) {
    var items = readCart();
    for (var i = 0; i < items.length; i++) {
      if (items[i].id === entry.id && (items[i].variant || '') === (entry.variant || '')) {
        items[i].qty += 1;
        writeCart(items);
        return items;
      }
    }
    items.push({ id: entry.id, name: entry.name, sku: entry.sku || '', priceCents: entry.priceCents, variant: entry.variant || '', shopifyVariantId: entry.shopifyVariantId || '', qty: 1 });
    writeCart(items);
    return items;
  }

  function runCheckout(items, msgEl) {
    msgEl.textContent = '';
    if (!items.length) { msgEl.textContent = 'Your cart is empty.'; return; }

    if (CFG.checkoutMode === 'paypal-cart' && CFG.paypalBusiness) {
      var form = document.createElement('form');
      form.method = 'POST';
      form.action = CFG.paypalSandbox ? 'https://www.sandbox.paypal.com/cgi-bin/webscr' : 'https://www.paypal.com/cgi-bin/webscr';
      var addField = function (k, v) { var i = document.createElement('input'); i.type = 'hidden'; i.name = k; i.value = v; form.appendChild(i); };
      addField('cmd', '_cart');
      addField('upload', '1');
      addField('business', CFG.paypalBusiness);
      addField('currency_code', CFG.currency);
      for (var i = 0; i < items.length; i++) {
        var idx = i + 1;
        addField('item_name_' + idx, items[i].name);
        addField('amount_' + idx, CFG.currency === 'JPY' ? String(Math.round(items[i].priceCents / 100)) : (items[i].priceCents / 100).toFixed(2));
        addField('quantity_' + idx, String(items[i].qty));
        if (items[i].sku) addField('item_number_' + idx, items[i].sku);
        if (items[i].variant) { addField('on0_' + idx, 'Option'); addField('os0_' + idx, items[i].variant); }
      }
      document.body.appendChild(form);
      form.submit();
      return;
    }

    if (CFG.checkoutMode === 'shopify-cart' && CFG.shopifyDomain) {
      var pairs = [];
      for (var s = 0; s < items.length; s++) {
        if (/^\\d{4,24}$/.test(items[s].shopifyVariantId || '')) pairs.push(items[s].shopifyVariantId + ':' + items[s].qty);
      }
      if (!pairs.length) { msgEl.textContent = 'Add Shopify Variant IDs to products to check out via Shopify.'; return; }
      location.href = 'https://' + CFG.shopifyDomain + '/cart/' + pairs.join(',');
      return;
    }

    var subtotal = 0;
    var lines = ['Order Request — ' + CFG.storeName, ''];
    for (var k = 0; k < items.length; k++) {
      var lineTotal = items[k].priceCents * items[k].qty;
      subtotal += lineTotal;
      lines.push('- ' + items[k].qty + 'x ' + items[k].name + (items[k].variant ? ' (' + items[k].variant + ')' : '') + ' — ' + fmt(lineTotal));
    }
    lines.push('', 'Subtotal: ' + fmt(subtotal));
    var text = lines.join('\\n');

    if (/^\\d{7,15}$/.test(CFG.whatsappPhone || '')) {
      window.open('https://wa.me/' + CFG.whatsappPhone + '?text=' + encodeURIComponent(text), '_blank', 'noopener,noreferrer');
      return;
    }
    if (CFG.orderEmail) {
      location.href = 'mailto:' + encodeURIComponent(CFG.orderEmail) + '?subject=' + encodeURIComponent('New Order — ' + CFG.storeName) + '&body=' + encodeURIComponent(text);
      return;
    }
    msgEl.textContent = 'Configure PayPal, Shopify, WhatsApp, or Order Email in Store settings to enable checkout.';
  }

  function buildDrawer() {
    var backdrop = document.createElement('div');
    backdrop.className = 'likha-cart-backdrop';
    backdrop.hidden = true;
    var drawer = document.createElement('aside');
    drawer.className = 'likha-cart-drawer';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-label', 'Shopping cart');

    var head = document.createElement('div');
    head.className = 'likha-cart-head';
    var h3 = document.createElement('h3');
    h3.style.margin = '0';
    h3.textContent = 'Shopping Cart';
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'Close';
    closeBtn.addEventListener('click', function () { backdrop.hidden = true; });
    head.appendChild(h3);
    head.appendChild(closeBtn);

    var list = document.createElement('div');
    list.className = 'likha-cart-list';
    var foot = document.createElement('div');
    foot.className = 'likha-cart-foot';
    var totalRow = document.createElement('div');
    totalRow.className = 'likha-cart-total';
    var totalLabel = document.createElement('span');
    totalLabel.textContent = 'Subtotal';
    var totalVal = document.createElement('span');
    totalRow.appendChild(totalLabel);
    totalRow.appendChild(totalVal);

    var msg = document.createElement('p');
    msg.className = 'likha-cart-msg';
    var checkoutBtn = document.createElement('button');
    checkoutBtn.type = 'button';
    checkoutBtn.className = 'button';
    checkoutBtn.style.border = '0';
    checkoutBtn.style.cursor = 'pointer';
    checkoutBtn.textContent = CFG.checkoutMode === 'paypal-cart' ? 'Checkout with PayPal' : CFG.checkoutMode === 'shopify-cart' ? 'Checkout on Shopify' : 'Send Order Request';
    checkoutBtn.addEventListener('click', function () { runCheckout(readCart(), msg); });

    foot.appendChild(totalRow);
    foot.appendChild(msg);
    foot.appendChild(checkoutBtn);
    drawer.appendChild(head);
    drawer.appendChild(list);
    drawer.appendChild(foot);
    backdrop.appendChild(drawer);
    backdrop.addEventListener('click', function (ev) { if (ev.target === backdrop) backdrop.hidden = true; });
    document.body.appendChild(backdrop);

    function render() {
      var items = readCart();
      while (list.firstChild) list.removeChild(list.firstChild);
      var sum = 0;
      if (!items.length) {
        var empty = document.createElement('p');
        empty.textContent = 'Your cart is empty.';
        list.appendChild(empty);
      }
      for (var i = 0; i < items.length; i++) {
        (function (idx, item) {
          sum += item.priceCents * item.qty;
          var row = document.createElement('div');
          row.className = 'likha-cart-row';
          var info = document.createElement('div');
          var title = document.createElement('strong');
          title.textContent = item.name;
          var sub = document.createElement('div');
          sub.style.fontSize = '.82rem';
          sub.style.opacity = '.75';
          sub.textContent = (item.variant ? item.variant + ' · ' : '') + fmt(item.priceCents);
          info.appendChild(title);
          info.appendChild(sub);

          var qtyBox = document.createElement('div');
          qtyBox.className = 'likha-cart-qty';
          var minus = document.createElement('button');
          minus.type = 'button';
          minus.textContent = '−';
          minus.addEventListener('click', function () {
            var next = readCart();
            if (next[idx].qty > 1) next[idx].qty -= 1; else next.splice(idx, 1);
            writeCart(next); render();
          });
          var qSpan = document.createElement('span');
          qSpan.textContent = String(item.qty);
          var plus = document.createElement('button');
          plus.type = 'button';
          plus.textContent = '+';
          plus.addEventListener('click', function () {
            var next = readCart();
            next[idx].qty += 1;
            writeCart(next); render();
          });
          qtyBox.appendChild(minus);
          qtyBox.appendChild(qSpan);
          qtyBox.appendChild(plus);
          row.appendChild(info);
          row.appendChild(qtyBox);
          list.appendChild(row);
        })(i, items[i]);
      }
      totalVal.textContent = fmt(sum);
    }

    return { open: function () { render(); backdrop.hidden = false; }, render: render };
  }

  function init() {
    updateBadges(readCart());
    var drawer = buildDrawer();
    document.addEventListener('click', function (ev) {
      var openBtn = ev.target && ev.target.closest ? ev.target.closest('[data-likha-open-cart]') : null;
      if (openBtn) { drawer.open(); return; }
      var addBtn = ev.target && ev.target.closest ? ev.target.closest('[data-likha-add-to-cart]') : null;
      if (!addBtn) return;
      var card = addBtn.closest('.likha-store-card');
      var sel = card ? card.querySelector('[data-likha-variant]') : null;
      addItem({
        id: addBtn.getAttribute('data-product-id') || '',
        name: addBtn.getAttribute('data-product-name') || 'Item',
        sku: addBtn.getAttribute('data-product-sku') || '',
        priceCents: parseInt(addBtn.getAttribute('data-product-price') || '0', 10) || 0,
        variant: sel ? sel.value : '',
        shopifyVariantId: addBtn.getAttribute('data-shopify-variant') || '',
      });
      drawer.open();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
`
}
