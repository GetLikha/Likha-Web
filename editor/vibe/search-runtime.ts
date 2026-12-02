/**
 * @fileoverview Zero-dependency static search runtime emitted as
 * `assets/likha-search.js` when a site uses the Client-Side Site Search plugin.
 *
 * Security invariants:
 * - Same-origin `fetch('assets/search-index.json')` only.
 * - All DOM rendering uses `document.createElement` + `textContent` (zero `innerHTML`).
 * - No `eval`, `Function`, `document.cookie`, or third-party requests.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.

/** Lightweight CSS appended to exported sites when a Search widget is present. */
export const LIKHA_SEARCH_CSS = [
  '.likha-search-widget{position:relative;max-width:560px;width:100%}',
  '.likha-search-input{width:100%;padding:10px 14px;border:1px solid #cbd5e1;border-radius:var(--radius-base,8px);font:inherit;background:#fff;color:#0f172a}',
  '.likha-search-input:focus{outline:2px solid var(--color-brand,#0038a8);outline-offset:1px}',
  '.likha-search-tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}',
  '.likha-search-tag{border:1px solid #cbd5e1;background:#f8fafc;color:#334155;border-radius:999px;padding:3px 10px;font-size:.78rem;cursor:pointer}',
  '.likha-search-tag[aria-pressed="true"]{background:var(--color-brand,#0038a8);color:#fff;border-color:transparent}',
  '.likha-search-results{position:absolute;left:0;right:0;top:100%;z-index:40;margin-top:6px;background:#fff;border:1px solid #cbd5e1;border-radius:var(--radius-base,8px);box-shadow:0 12px 32px rgba(15,23,42,.14);max-height:380px;overflow:auto;padding:6px}',
  '.likha-search-item{display:block;padding:10px 12px;border-radius:6px;text-decoration:none;color:#0f172a}',
  '.likha-search-item:hover,.likha-search-item:focus{background:#f1f5f9;outline:none}',
  '.likha-search-item-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-weight:600;font-size:.92rem}',
  '.likha-search-badge{font-size:.7rem;text-transform:uppercase;letter-spacing:.04em;padding:2px 6px;border-radius:4px;background:#e2e8f0;color:#334155}',
  '.likha-search-excerpt{margin:4px 0 0;font-size:.82rem;color:#475569}',
  '.likha-search-empty{padding:12px;font-size:.86rem;color:#64748b}',
  '@keyframes likhaSearchPulse{0%{box-shadow:0 0 0 4px rgba(251,209,22,.85)}100%{box-shadow:0 0 0 0 rgba(251,209,22,0)}}',
  '.likha-search-highlight{animation:likhaSearchPulse 1.8s ease-out 1;border-radius:6px}',
].join('\n')

/** Returns the standalone ES2020 static script written to `assets/likha-search.js`. */
export const LIKHA_SEARCH_JS = `/* Likha Web — Client-Side Site Search Runtime (AGPL-3.0-only, $0 static) */
(function () {
  var cache = null;
  var loading = null;

  function loadIndex() {
    if (cache) return Promise.resolve(cache);
    if (!loading) {
      loading = fetch('assets/search-index.json', { credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.json() : { version: 1, tags: [], documents: [] }; })
        .then(function (data) { cache = data && Array.isArray(data.documents) ? data : { version: 1, tags: [], documents: [] }; return cache; })
        .catch(function () { cache = { version: 1, tags: [], documents: [] }; return cache; });
    }
    return loading;
  }

  function parseQueryTags(q) {
    var out = [];
    var m = q.match(/#[a-z][a-z0-9-]{1,31}/gi) || [];
    for (var i = 0; i < m.length; i++) {
      var slug = m[i].slice(1).toLowerCase();
      if (out.indexOf(slug) === -1) out.push(slug);
    }
    return out;
  }

  function scoreDocs(index, rawQuery, activeKind, limit) {
    var q = (rawQuery || '').trim().toLowerCase();
    if (!q) return [];
    var reqTags = parseQueryTags(q);
    var clean = q.replace(/#[a-z0-9-]+/gi, ' ').replace(/\\s+/g, ' ').trim();
    var terms = clean ? clean.split(' ') : [];
    var hits = [];
    var docs = index.documents || [];

    for (var i = 0; i < docs.length; i++) {
      var doc = docs[i];
      if (activeKind && activeKind !== 'all' && doc.kind !== activeKind) continue;
      var dtags = Array.isArray(doc.tags) ? doc.tags : [];
      var score = 0;
      var ok = true;

      for (var t = 0; t < reqTags.length; t++) {
        var req = reqTags[t];
        var matched = false;
        for (var j = 0; j < dtags.length; j++) {
          if (dtags[j] === req) { score += 50; matched = true; break; }
          if (dtags[j].indexOf(req) === 0) { score += 25; matched = true; break; }
        }
        if (!matched) { ok = false; break; }
      }
      if (!ok) continue;

      if (terms.length) {
        var title = (doc.title || '').toLowerCase();
        var excerpt = (doc.excerpt || '').toLowerCase();
        var meta = ((doc.category || '') + ' ' + (doc.sku || '') + ' ' + (doc.keywords || '') + ' ' + dtags.join(' ')).toLowerCase();
        var any = false;
        for (var k = 0; k < terms.length; k++) {
          var term = terms[k];
          if (title === term) { score += 40; any = true; }
          else if (title.indexOf(term) === 0) { score += 30; any = true; }
          else if (title.indexOf(term) !== -1) { score += 20; any = true; }
          if (meta.indexOf(term) !== -1) { score += 16; any = true; }
          if (excerpt.indexOf(term) !== -1) { score += 8; any = true; }
        }
        if (!any) continue;
      }

      if (score > 0) hits.push({ doc: doc, score: score });
    }

    hits.sort(function (a, b) {
      return b.score - a.score || (a.doc.title || '').localeCompare(b.doc.title || '');
    });
    return hits.slice(0, limit || 12);
  }

  function highlightAnchor(hash) {
    if (!hash || hash.charAt(0) !== '#') return;
    var target = document.getElementById(hash.slice(1));
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.classList.remove('likha-search-highlight');
    void target.offsetWidth;
    target.classList.add('likha-search-highlight');
  }

  function mountWidget(root) {
    var input = root.querySelector('[data-likha-search-input]') || root.querySelector('input[type="search"],input[type="text"]');
    if (!input) return;
    var results = root.querySelector('[data-likha-search-results]');
    if (!results) {
      results = document.createElement('div');
      results.className = 'likha-search-results';
      results.setAttribute('role', 'listbox');
      results.hidden = true;
      root.appendChild(results);
    }
    var tagBar = root.querySelector('[data-likha-search-tags]');
    if (!tagBar) {
      tagBar = document.createElement('div');
      tagBar.className = 'likha-search-tags';
      root.insertBefore(tagBar, results);
    }

    var maxResults = parseInt(root.getAttribute('data-likha-search-limit') || '12', 10) || 12;
    var activeKind = 'all';

    function renderHits(hits) {
      while (results.firstChild) results.removeChild(results.firstChild);
      if (!input.value.trim()) { results.hidden = true; return; }
      results.hidden = false;
      if (!hits.length) {
        var empty = document.createElement('div');
        empty.className = 'likha-search-empty';
        empty.textContent = 'No matching results. Try another keyword or #hashtag.';
        results.appendChild(empty);
        return;
      }
      for (var i = 0; i < hits.length; i++) {
        var doc = hits[i].doc;
        var a = document.createElement('a');
        a.className = 'likha-search-item';
        a.setAttribute('role', 'option');
        a.href = doc.url || 'index.html';
        a.addEventListener('click', function (ev) {
          var href = ev.currentTarget.getAttribute('href') || '';
          var hashIdx = href.indexOf('#');
          var curFile = (location.pathname.split('/').pop() || 'index.html');
          if (hashIdx !== -1 && (href.slice(0, hashIdx) === '' || href.slice(0, hashIdx) === curFile)) {
            results.hidden = true;
            highlightAnchor(href.slice(hashIdx));
          }
        });

        var head = document.createElement('div');
        head.className = 'likha-search-item-head';
        var titleSpan = document.createElement('span');
        titleSpan.textContent = doc.price ? (doc.title + ' · ' + doc.price) : doc.title;
        var badge = document.createElement('span');
        badge.className = 'likha-search-badge';
        badge.textContent = doc.kind;
        head.appendChild(titleSpan);
        head.appendChild(badge);
        a.appendChild(head);

        if (doc.excerpt) {
          var p = document.createElement('p');
          p.className = 'likha-search-excerpt';
          p.textContent = doc.excerpt;
          a.appendChild(p);
        }
        results.appendChild(a);
      }
    }

    function run() {
      loadIndex().then(function (index) {
        if (!tagBar.childNodes.length && index.tags && index.tags.length) {
          var topTags = index.tags.slice(0, 8);
          for (var i = 0; i < topTags.length; i++) {
            (function (tag) {
              var btn = document.createElement('button');
              btn.type = 'button';
              btn.className = 'likha-search-tag';
              btn.textContent = '#' + tag;
              btn.setAttribute('aria-pressed', 'false');
              btn.addEventListener('click', function () {
                var token = '#' + tag;
                var cur = input.value.trim();
                if (cur.toLowerCase().indexOf(token) !== -1) {
                  input.value = cur.replace(new RegExp(token + '\\b', 'ig'), '').replace(/\\s+/g, ' ').trim();
                  btn.setAttribute('aria-pressed', 'false');
                } else {
                  input.value = (cur ? cur + ' ' : '') + token;
                  btn.setAttribute('aria-pressed', 'true');
                }
                run();
                input.focus();
              });
              tagBar.appendChild(btn);
            })(topTags[i]);
          }
        }
        renderHits(scoreDocs(index, input.value, activeKind, maxResults));
      });
    }

    input.addEventListener('input', run);
    input.addEventListener('focus', run);
    input.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') { results.hidden = true; }
    });
    document.addEventListener('click', function (ev) {
      if (!root.contains(ev.target)) results.hidden = true;
    });
  }

  function init() {
    var widgets = document.querySelectorAll('[data-likha-search-widget]');
    for (var i = 0; i < widgets.length; i++) mountWidget(widgets[i]);
    if (location.hash) highlightAnchor(location.hash);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
`
