// The Book page: choose what goes in a PDF of the world (templates, articles,
// down to their headings), see its pages, and save it with the browser's
// "Save as PDF". Pages are laid out by Paged.js (vendor/paged.min.js, loaded
// here only). The choices are kept with the world (js/book.js).
import * as store from '../store.js';
import { TYPES } from '../store.js';
import { parentOf } from '../templates.js';
import {
  LOOKS, PAGES, PARTS, bookSettings, categories, included, isEmpty, headingList, typeHeadings, buildBook, pageCSS, ownPage, contents, PLACES, placeOf, isSpread,
} from '../book.js';
import { versionsOf } from '../versions.js';
import { $, esc } from '../util.js';
import { view, state, setTitle, pageHead, icon, worldCrumb, sep } from '../ui.js';

const norm = (s) => String(s || '').replace(/[*_`~]/g, '').trim().toLowerCase();

let paged = null;
function loadPaged() {
  if (window.PagedModule) return Promise.resolve();
  paged ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'vendor/paged.min.js';
    s.onload = () => { keepTogether(window.PagedModule); pageByPage(window.PagedModule); resolve(); };
    s.onerror = () => { paged = null; reject(new Error('the page layout library didn’t load')); };
    document.head.append(s);
  });
  return paged;
}
// Blocks a page mustn't split: an article's opening (its title with the
// infobox, map or summary under it) and a heading with what follows it
// (.pa-open, .keep in js/book.js). Paged.js keeps an element whole only when
// that element itself overflows, not something inside it, so when the break
// would fall inside one of these, it's moved to before the whole block, unless
// the block already starts at the top of the page or a column (moving it
// there would gain nothing).
function keepTogether(P) {
  P.registerHandlers(class extends P.Handler {
    onOverflow(range, rendered, bounds) {
      if (!range) return undefined;
      const c = range.startContainer;
      const node = c.nodeType === 1 ? c.childNodes[range.startOffset] || c : c;
      const block = (node.nodeType === 1 ? node : node.parentElement)?.closest?.('.pa-open, .keep');
      if (!block || !rendered.contains(block)) return undefined;
      const top = block.getBoundingClientRect().top;
      const col = block.closest('.pa-run, .pa');
      const atTop = top <= bounds.top + 2 || (col && [...col.querySelectorAll('.pa-open, .keep')].some((b) => b !== block && b.getBoundingClientRect().top > top + 2 && b.getBoundingClientRect().left < block.getBoundingClientRect().left - 2));
      if (atTop) return undefined;
      const r = document.createRange();
      r.selectNode(block);
      return r;
    }
  });
}

// Each layout is a job; a newer one (a change made meanwhile) ends the one
// before it at its next page instead of letting it run to the end. Each page,
// once done, is shown in the preview straight away (job.page).
class Stale extends Error {}
let job = null;
function pageByPage(P) {
  P.registerHandlers(class extends P.Handler {
    finalizePage(pageElement, page, breakToken, chunker) {
      const j = pageElement.closest('[data-job]')?.dataset.job;
      if (!job || j !== job.id) {
        // Its pages stop watching their size, as a finished layout's do (they're about to go).
        for (const pg of chunker.pages) { pg.listening = false; pg.removeListeners?.(); }
        chunker.q.clear();
        throw new Stale();
      }
      job.page?.(pageElement, chunker.pages.indexOf(page));
    }
  });
}

const pagedStyles = () => [...document.querySelectorAll('style[data-pagedjs-inserted-styles]')];

export function viewBook(wid, { only = null } = {}) {
  const w = store.world(wid);
  const single = only ? store.article(only) : null;
  if (only && single?.worldId !== wid) return null;
  const s = bookSettings(w);
  let gm = false; // never kept: every export starts without secrets
  const open = new Set(single ? [] : [categories(wid, s)[0]?.type]); // templates unfolded
  const openArts = new Set(single ? [single.id] : []); // articles showing their headings
  setTitle(single ? `${single.title} · PDF` : 'Book');
  document.body.classList.add('bk-on');

  view.innerHTML = `<section class="page" style="max-width:1320px">
    ${pageHead({
      eyebrow: `${worldCrumb(wid)} ${sep} ${single ? `<a href="#/w/${wid}/a/${single.id}">${esc(single.title)}</a>` : 'Export'}`,
      title: single ? 'PDF' : 'Book',
      actions: `<button class="btn primary" id="bkSave">${icon('download-simple')} Save PDF</button>`,
    })}
    <div class="bk"><div class="bk-side" id="bkSide"></div>
      <div class="bk-main" id="bkMain"><div class="bk-bar"><span id="bkCount"></span><span class="bk-busy">Laying out pages…</span><span class="spacer"></span><span class="muted small">Opens your browser’s print window: choose <b>Save as PDF</b>.</span></div>
        <div id="bkPages"></div></div></div>
  </section>`;
  const side = $('#bkSide'), main = $('#bkMain'), pagesBox = $('#bkPages');

  // ---- the choices
  const cb = (k, on, extra = '') => `<input type="checkbox" data-k="${esc(k)}" ${on ? 'checked' : ''} ${extra}>`;
  const car = (k, isOpen, label) => `<button type="button" class="car" data-open="${esc(k)}" aria-expanded="${isOpen}" aria-label="${isOpen ? 'Fold' : 'Unfold'} ${esc(label)}">${icon(isOpen ? 'caret-down' : 'caret-right')}</button>`;

  function headsHTML(a) {
    const byType = new Set((s.dropType[parentOf(a.type)] || []).map(norm));
    const mine = new Set((s.dropArt[a.id] || []).map(norm));
    const label = (TYPES[parentOf(a.type)] || TYPES.article).label.toLowerCase();
    const top = Math.min(...headingList(a.body).map((h) => h.level));
    return `<div class="bk-heads">${headingList(a.body).map((h) => {
      const k = norm(h.text), all = byType.has(k), on = !all && !mine.has(k);
      return `<div class="bk-row l${Math.min(h.level - top, 3)}${on ? '' : ' off'}"><label>${cb(`h:${a.id}:${k}`, on, all ? 'disabled' : '')} <span class="t">${esc(h.text)}</span></label>${all ? `<span class="n">every ${esc(label)}</span>` : ''}</div>`;
    }).join('') || '<p class="muted small" style="margin:.2rem 0">No headings.</p>'}</div>`;
  }

  // Own page: starts a new page, and nothing else shares it.
  // A map attached to an article in the book goes with it: where is chosen instead.
  const ownBtn = (x, isMap = false) => {
    const on = ownPage(s, x, isMap);
    return `<button type="button" class="bk-own${on ? ' on' : ''}" data-own="${esc(x.id)}" data-map="${isMap ? 1 : ''}" aria-pressed="${on}" title="${on ? 'Has a page of its own. Click to let it share a page.' : 'Shares a page with what’s around it. Click to give it a page of its own.'}" aria-label="Page of its own: ${esc(x.title || x.name)}">${icon('file-text')}</button>`;
  };
  // A map at the back across two facing pages, or not.
  const spreadBtn = (m) => {
    const on = isSpread(s, m);
    return `<button type="button" class="bk-own${on ? ' on' : ''}" data-spread="${esc(m.id)}" aria-pressed="${on}" title="${on ? 'Across two facing pages. Click for one page.' : 'On one page. Click to spread it across two facing pages.'}" aria-label="Across two pages: ${esc(m.name)}">${icon('book-open-text')}</button>`;
  };
  const placeSel = (m, at) => `<select class="bk-place small" data-place="${esc(m.id)}" title="Attached to “${esc(at.title)}”" aria-label="Where “${esc(m.name)}” goes in “${esc(at.title)}”">${Object.entries(PLACES).map(([k, l]) => `<option value="${k}" ${placeOf(s, m) === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  // Under an article with its map in the book: where the map goes, there too.
  let artMaps = new Map(); // articleId → [map], set by sideHTML
  const mapLine = (a) => (artMaps.get(a.id) || []).map((m) => `<div class="bk-attached bk-mapline">${icon('map-trifold')} <span class="t">${esc(m.name)}</span>${placeSel(m, a)}</div>`).join('');

  // Templates, and articles within one, are put in the book's order by dragging
  // their grips (or the arrow keys on one): see "reordering" below.
  const grip = (k, label) => `<button type="button" class="bk-grip" data-grip="${esc(k)}" aria-label="Move ${esc(label)}" title="Drag to change where it goes in the book, or use the arrow keys">${icon('dots-six-vertical')}</button>`;

  function articleRow(a) {
    const on = included(s, a);
    const heads = headingList(a.body);
    const dropped = heads.filter((h) => !on || (s.dropType[parentOf(a.type)] || []).concat(s.dropArt[a.id] || []).map(norm).includes(norm(h.text))).length;
    const shown = openArts.has(a.id);
    return `<li data-art="${esc(a.id)}"><div class="bk-row${on ? '' : ' off'}">${single ? '' : grip('a:' + a.id, a.title)}<label>${cb(`a:${a.id}`, on)}<span class="t">${esc(a.title)}</span></label>
      ${on && !single ? ownBtn(a) : ''}${heads.length && on ? `<button type="button" class="bk-chip" data-heads="${a.id}" aria-expanded="${shown}">${dropped ? `${heads.length - dropped} of ${heads.length} headings` : 'all headings'}</button>`
        : isEmpty(a) ? '<span class="n">empty</span>' : ''}</div>
      ${on && !single ? mapLine(a) : ''}
      ${shown && on && heads.length ? headsHTML(a) : ''}</li>`;
  }

  function catHTML(c) {
    const inc = c.articles.filter((a) => included(s, a)).length;
    const isOpen = open.has(c.type);
    const th = typeHeadings(c.articles).filter((h) => h.count > 1 || c.articles.length === 1);
    const drop = new Set((s.dropType[c.type] || []).map(norm));
    return `<li data-type="${esc(c.type)}"><div class="bk-row${inc ? '' : ' off'}">${grip('t:' + c.type, c.t.plural)}${car('t:' + c.type, isOpen, c.t.plural)}<label>${cb(`t:${c.type}`, inc === c.articles.length, inc && inc < c.articles.length ? 'data-half' : '')}<span class="ti">${icon(c.t.icon || 'file-text')}</span><span class="t">${esc(c.t.plural)}</span></label>
      <span class="n">${inc === c.articles.length ? inc : `${inc} of ${c.articles.length}`}</span></div>
      ${isOpen ? `${th.length && inc ? `<div class="bk-cat-heads"><div class="lbl">Headings in every ${esc(c.t.label.toLowerCase())}</div>
        ${th.map((h) => `<div class="bk-row${drop.has(norm(h.text)) ? ' off' : ''}"><label>${cb(`th:${c.type}:${norm(h.text)}`, !drop.has(norm(h.text)))} <span class="t">${esc(h.text)}</span></label><span class="n">${h.count}</span></div>`).join('')}</div>` : ''}
        <ul>${c.articles.map(articleRow).join('')}</ul>` : ''}</li>`;
  }

  function sideHTML() {
    const cats = categories(wid, s);
    const all = cats.flatMap((c) => c.articles);
    const allMaps = store.mapsOf(wid).sort((x, y) => x.name.localeCompare(y.name));
    const c = contents(wid, s);
    artMaps = c.withArticle;
    const at = new Map([...c.withArticle].map(([aid, ms]) => [ms[0].id, store.article(aid)]));
    const tags = [...new Set(all.flatMap((a) => a.tags || []))].sort((x, y) => x.localeCompare(y));
    const anyVersions = (single ? [single] : all).some((a) => versionsOf(a));
    const parts = single ? ['pictures', 'rels', ...(anyVersions ? ['versions'] : [])] : ['cover', 'toc', 'timeline', 'index', 'pictures', 'rels', ...(anyVersions ? ['versions'] : []), 'ownPages', 'typePage'];
    return `${single ? `<div class="bk-sec"><div class="field-label">Headings</div>
        ${headingList(single.body).length ? headsHTML(single).replace('class="bk-heads"', 'class="bk-heads" style="margin-left:0"') : '<p class="muted small">This article has no headings.</p>'}
        <p class="small" style="margin:.7rem 0 0"><a href="#/w/${wid}/book">${icon('books')} A book of the whole world</a></p></div>`
      : `<div class="bk-sec"><div class="field-label">Articles <small>${all.filter((a) => included(s, a)).length} of ${all.length}</small></div>
        <ul class="bk-tree">
          ${allMaps.length ? `<li><div class="bk-row${s.parts.maps ? '' : ' off'}">${car('maps', open.has('maps'), 'Maps')}<label>${cb('maps', s.parts.maps && allMaps.some((m) => !s.skipMaps.includes(m.id)))}<span class="ti">${icon('map-trifold')}</span><span class="t">Maps</span></label><span class="n">${allMaps.length}</span></div>
            ${open.has('maps') ? `<ul>${allMaps.map((m) => `<li><div class="bk-row${s.parts.maps && !s.skipMaps.includes(m.id) ? '' : ' off'}"><label>${cb(`m:${m.id}`, s.parts.maps && !s.skipMaps.includes(m.id))}<span class="t">${esc(m.name)}</span></label>${s.parts.maps && !s.skipMaps.includes(m.id) ? (at.get(m.id) ? placeSel(m, at.get(m.id)) : spreadBtn(m) + (isSpread(s, m) ? '' : ownBtn(m, true))) : ''}</div>
              ${s.parts.maps && !s.skipMaps.includes(m.id) && at.get(m.id) ? `<div class="bk-attached">${icon('link-simple')} In “${esc(at.get(m.id).title)}”</div>` : ''}</li>`).join('')}</ul>` : ''}</li>` : ''}
          ${cats.map(catHTML).join('')}
        </ul>
        <div class="actions left" style="margin-top:.5rem">
          ${tags.length ? `<select id="bkTag" class="small" aria-label="Choose articles by tag"><option value="">By tag…</option>${tags.map((t) => `<option value="${esc(t)}">#${esc(t)}</option>`).join('')}</select>` : ''}
          <button type="button" class="btn small quiet" data-all>Select all</button><button type="button" class="btn small quiet" data-none>None</button>
          ${s.order.types.length || Object.keys(s.order.arts).length ? '<button type="button" class="btn small quiet" data-az title="Put templates and articles back in their usual order">Back to A–Z</button>' : ''}</div>
        <p class="muted small bk-hint">Drag ${icon('dots-six-vertical')} to change the order.</p></div>`}
      <div class="bk-sec"><div class="field-label">Also include</div>
        <div class="bk-opts">${parts.map((p) => `<label class="check${p === 'ownPages' || p === 'typePage' ? ' wide' : ''}">${cb('p:' + p, s.parts[p])} ${PARTS[p]}</label>`).join('')}</div>
        ${!single && s.parts.maps && artMaps.size ? `<label class="bk-mapplace">Maps in their articles <select class="small" data-mapplace>${Object.entries(PLACES).map(([k, l]) => `<option value="${k}" ${s.mapPlace === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
        <label class="check secret-opt">${cb('gm', gm)} <span>Secrets &amp; GM notes<small>Leave off for a copy for players.</small></span></label></div>
      <div class="bk-sec"><div class="field-label">Look</div>
        <div class="bk-looks">${Object.entries(LOOKS).map(([k, l]) => `<button type="button" class="bk-look${s.look === k ? ' on' : ''}" data-look="${k}" aria-pressed="${s.look === k}"><i></i>${esc(l.label)}</button>`).join('')}</div>
        ${LOOKS[s.look].texture ? `<label class="check bk-texture">${cb('texture', s.texture)} ${esc(LOOKS[s.look].texture)}</label>` : ''}
        <div class="seg bk-pagesize">${Object.entries(PAGES).map(([k, l]) => `<button type="button" data-page="${k}" class="${s.page === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>`;
  }

  function drawSide() {
    const focused = document.activeElement?.closest?.('#bkSide') ? document.activeElement : null;
    const key = focused && (focused.dataset.k ? `[data-k="${CSS.escape(focused.dataset.k)}"]`
      : focused.dataset.open ? `[data-open="${CSS.escape(focused.dataset.open)}"]` : focused.dataset.heads ? `[data-heads="${CSS.escape(focused.dataset.heads)}"]`
        : focused.dataset.grip ? `[data-grip="${CSS.escape(focused.dataset.grip)}"]` : focused.dataset.spread ? `[data-spread="${CSS.escape(focused.dataset.spread)}"]` : focused.dataset.place ? `[data-place="${CSS.escape(focused.dataset.place)}"]` : focused.matches('[data-mapplace]') ? '[data-mapplace]'
        : focused.dataset.look ? `[data-look="${focused.dataset.look}"]` : focused.dataset.page ? `[data-page="${focused.dataset.page}"]` : null);
    side.innerHTML = sideHTML();
    for (const h of side.querySelectorAll('[data-half]')) h.indeterminate = true;
    if (key) side.querySelector(key)?.focus();
  }

  // ---- changes
  let saveTimer = null;
  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const cur = store.world(wid);
      if (cur) store.save('worlds', { ...cur, book: { ...s } });
    }, 500);
  };
  const changed = () => { drawSide(); save(); redraw(); };
  const toggle = (list, v, on) => { const i = list.indexOf(v); if (on && i < 0) list.push(v); if (!on && i >= 0) list.splice(i, 1); };

  side.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.place) {
      if (el.value === s.mapPlace) delete s.place[el.dataset.place]; else s.place[el.dataset.place] = el.value;
      return changed();
    }
    if (el.matches('[data-mapplace]')) { s.mapPlace = el.value; return changed(); }
    if (el.id === 'bkTag') {
      const tag = el.value;
      if (!tag) return;
      s.skipTypes = [];
      s.picks = Object.fromEntries(store.articlesOf(wid).map((a) => [a.id, (a.tags || []).includes(tag)]));
      return changed();
    }
    const k = el.dataset.k;
    if (!k) return;
    const on = el.checked;
    // Keys: kind:id, or kind:id:heading for headings (a heading may hold ':').
    const [kind, a, b] = (({ i = k.indexOf(':'), j = k.indexOf(':', i + 1) }) => (j < 0 ? [k.slice(0, i), k.slice(i + 1)] : [k.slice(0, i), k.slice(i + 1, j), k.slice(j + 1)]))({});
    if (k === 'gm') { gm = on; drawSide(); return redraw(); }
    if (k === 'texture') { s.texture = on; return changed(); }
    if (k === 'maps') { s.parts.maps = on; if (on) s.skipMaps = []; return changed(); }
    if (kind === 'p') { s.parts[a] = on; if (a === 'ownPages') for (const id of Object.keys(s.own)) if (!store.map(id)) delete s.own[id]; }
    else if (kind === 'm') { if (on) s.parts.maps = true; toggle(s.skipMaps, a, !on); }
    else if (kind === 't') {
      toggle(s.skipTypes, a, !on);
      for (const art of store.articlesOf(wid)) if (parentOf(art.type) === a) delete s.picks[art.id];
    } else if (kind === 'a') {
      const art = store.article(a);
      delete s.picks[a];
      if (included(s, art) !== on) s.picks[a] = on;
    } else if (kind === 'th') {
      const list = (s.dropType[a] ||= []);
      toggle(list, b, !on);
      if (!list.length) delete s.dropType[a];
    } else if (kind === 'h') {
      const list = (s.dropArt[a] ||= []);
      toggle(list, b, !on);
      if (!list.length) delete s.dropArt[a];
    }
    changed();
  });
  side.addEventListener('click', (e) => {
    const own = e.target.closest('[data-own]');
    if (own) {
      const id = own.dataset.own, isMap = !!own.dataset.map;
      const x = isMap ? store.map(id) : store.article(id);
      const next = !ownPage(s, x, isMap);
      delete s.own[id];
      if (ownPage(s, x, isMap) !== next) s.own[id] = next;
      return changed();
    }
    const sp = e.target.closest('[data-spread]');
    if (sp) { const id = sp.dataset.spread; if (s.place[id] === 'spread') delete s.place[id]; else s.place[id] = 'spread'; return changed(); }
    const o = e.target.closest('[data-open]');
    if (o) { const k = o.dataset.open.replace(/^t:/, ''); open.has(k) ? open.delete(k) : open.add(k); return drawSide(); }
    const h = e.target.closest('[data-heads]');
    if (h) { const id = h.dataset.heads; openArts.has(id) ? openArts.delete(id) : openArts.add(id); return drawSide(); }
    const l = e.target.closest('[data-look]');
    if (l) { s.look = l.dataset.look; return changed(); }
    const p = e.target.closest('[data-page]');
    if (p) { s.page = p.dataset.page; return changed(); }
    if (e.target.closest('[data-all]')) { s.skipTypes = []; s.picks = {}; if (store.mapsOf(wid).length) { s.parts.maps = true; s.skipMaps = []; } return changed(); }
    if (e.target.closest('[data-az]')) { s.order = { types: [], arts: {} }; return changed(); }
    if (e.target.closest('[data-none]')) { s.skipTypes = categories(wid, s).map((c) => c.type); s.picks = {}; s.parts.maps = false; return changed(); }
  });

  // ---- reordering: drag a grip, or focus it and use the arrow keys. A
  // template moves among the templates, an article within its template.
  const rowOf = (g) => g.closest('li[data-type], li[data-art]');
  const peers = (row) => [...row.parentElement.children].filter((r) => r.matches(row.dataset.type ? '[data-type]' : '[data-art]'));
  const reordered = (row) => {
    const list = peers(row);
    if (row.dataset.type) s.order.types = list.map((r) => r.dataset.type);
    else s.order.arts[row.parentElement.closest('li[data-type]').dataset.type] = list.map((r) => r.dataset.art);
    changed();
  };
  side.addEventListener('keydown', (e) => {
    const g = e.target.closest('[data-grip]');
    if (!g || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const row = rowOf(g), list = peers(row), i = list.indexOf(row);
    const sib = list[i + (e.key === 'ArrowUp' ? -1 : 1)];
    if (!sib) return;
    if (e.key === 'ArrowUp') sib.before(row); else sib.after(row);
    g.focus(); // moving the row takes the focus away
    reordered(row);
  });
  side.addEventListener('pointerdown', (e) => {
    const g = e.target.closest('[data-grip]');
    if (!g || e.button !== 0) return;
    e.preventDefault();
    const row = rowOf(g);
    const key = () => peers(row).map((r) => r.dataset.type || r.dataset.art).join();
    const before = key();
    row.classList.add('dragging');
    const move = (ev) => {
      const list = peers(row);
      const over = list.find((r) => r !== row && ev.clientY < r.getBoundingClientRect().top + r.firstElementChild.offsetHeight / 2);
      if (over) { if (over !== list[list.indexOf(row) + 1]) over.before(row); } else if (list.at(-1) !== row) list.at(-1).after(row);
    };
    const up = () => {
      row.classList.remove('dragging');
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
      if (key() !== before) reordered(row);
    };
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  });

  // ---- the pages
  // A change starts the layout again (after a moment, so a few quick clicks
  // make one layout): the one under way stops at its next page. While the new
  // one runs, each page it finishes takes the place of the old one in the
  // preview, so the first pages are there to see long before a big book is
  // done; when it's done, pages left over from before go.
  let timer = null, running = null;
  const redraw = () => { clearTimeout(timer); if (job) job.id = 'stale'; timer = setTimeout(draw, 250); };
  async function draw() {
    timer = null;
    const me = { id: String(Math.random()) };
    const gone = () => job !== me || me.id === 'stale';
    job = me;
    await running; // the one before has stopped (at its next page) and cleaned up
    if (gone()) return;
    let done, stage = null;
    running = new Promise((r) => { done = r; });
    main.classList.add('busy');
    try {
      await loadPaged();
      const { root, articles, maps } = await buildBook(wid, s, { only, gm });
      if (gone() || !pagesBox.isConnected) return;
      if (!articles.length && !maps.length) {
        pagesBox.innerHTML = '<div class="bk-empty">Nothing chosen yet. Tick some articles or maps.</div>';
        $('#bkCount').textContent = '';
        return;
      }
      const old = pagedStyles();
      const look = `bk-render look-${s.look}${s.texture ? '' : ' no-texture'}`;
      // What's shown meanwhile: the pages so far, then the last layout's.
      let shown = pagesBox.querySelector(':scope > .bk-render');
      if (!shown) { shown = document.createElement('div'); pagesBox.replaceChildren(shown); }
      shown.className = `${look} ready`;
      let list = shown.querySelector('.pagedjs_pages');
      if (!list) { list = document.createElement('div'); list.className = 'pagedjs_pages'; shown.append(list); }
      for (const pg of list.children) pg.classList.add('bk-old');
      me.page = (pg, n) => {
        const copy = pg.cloneNode(true);
        for (const el of copy.querySelectorAll('[id]')) el.removeAttribute('id');
        const at = list.children[n];
        if (at) at.replaceWith(copy); else list.append(copy);
        $('#bkCount').innerHTML = `${icon('book-open-text')} ${n + 1} page${n ? 's' : ''} so far`;
      };
      const out = document.createElement('div');
      out.className = look;
      out.dataset.job = me.id;
      // Laid out out of sight at the top left of the window, not off-screen:
      // Paged.js reads a hidden element's empty box as sitting at 0,0, which
      // it would take for overflow if the pages were off to the left.
      stage = document.createElement('div');
      stage.className = 'bk-stage';
      stage.append(out);
      pagesBox.append(stage);
      // Paged.js lays out what's inside the element it's given; the book's own
      // element (its look's classes) then repeats on every page.
      const content = document.createElement('div');
      content.append(root);
      const flow = await new window.PagedModule.Previewer().preview(content, ['css/print/base.css', LOOKS[s.look].css, { 'page.css': pageCSS(s) }], out);
      old.forEach((el) => el.remove());
      // Laid out: stop Paged.js re-checking pages when the preview shrinks them.
      for (const pg of flow.pages || []) { pg.listening = false; pg.removeListeners?.(); }
      if (gone() || !pagesBox.isConnected) return;
      out.classList.add('ready');
      delete out.dataset.job;
      pagesBox.replaceChildren(out);
      stage = null;
      $('#bkCount').innerHTML = `${icon('book-open-text')} ${flow.total} page${flow.total === 1 ? '' : 's'}`;
    } catch (e) {
      // Stopped for a newer layout: the pages it made stay on show until the
      // newer one replaces them, and its styles go when that one is done.
      if (!(e instanceof Stale) && pagesBox.isConnected) pagesBox.innerHTML = `<div class="bk-empty">Couldn’t lay out the pages: ${esc(e.message)}</div>`;
    } finally {
      stage?.remove();
      if (job === me) { job = null; main.classList.remove('busy'); }
      done();
    }
  }

  // ---- a page, large: click a page; ← → for the others, Esc or a click outside closes
  let lb = null;
  // The pages on show, not those still being laid out out of sight (.bk-stage).
  const shownPages = () => [...pagesBox.querySelectorAll(':scope > .bk-render .pagedjs_page')];
  const closeLB = () => { lb?.remove(); lb = null; removeEventListener('keydown', lbKey, true); };
  function lbKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeLB(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); showPage(lb.n + (e.key === 'ArrowLeft' ? -1 : 1)); }
  }
  function showPage(n) {
    const all = shownPages();
    const src = all[n];
    if (!src) return;
    const render = pagesBox.querySelector(':scope > .bk-render');
    if (!lb) {
      lb = document.createElement('div');
      lb.className = 'bk-lb';
      lb.setAttribute('role', 'dialog');
      lb.setAttribute('aria-modal', 'true');
      lb.innerHTML = `<div class="bk-lb-stage"></div>
        <button type="button" class="icon-btn bk-lb-prev" aria-label="Previous page">${icon('caret-left')}</button>
        <button type="button" class="icon-btn bk-lb-next" aria-label="Next page">${icon('caret-right')}</button>
        <div class="bk-lb-num"></div>
        <button type="button" class="icon-btn lightbox-close" aria-label="Close">${icon('x')}</button>`;
      lb.addEventListener('click', (e) => {
        if (e.target.closest('.bk-lb-prev')) return showPage(lb.n - 1);
        if (e.target.closest('.bk-lb-next')) return showPage(lb.n + 1);
        if (e.target.closest('.lightbox-close') || !e.target.closest('.pagedjs_page')) return closeLB();
        const a = e.target.closest('a[href^="#p"]'); // a link in the book: go to its page
        if (a) { e.preventDefault(); const t = pagesBox.querySelector(`:scope > .bk-render ${a.getAttribute('href')}`); const i = shownPages().indexOf(t?.closest('.pagedjs_page')); if (i >= 0) showPage(i); }
      });
      document.body.append(lb);
      addEventListener('keydown', lbKey, true);
    }
    lb.n = n;
    // The page as laid out, at a size that fits the window. Its page number
    // counts on from the pages before it.
    const copy = src.cloneNode(true);
    for (const el of copy.querySelectorAll('[id]')) el.removeAttribute('id');
    const w = src.offsetWidth, h = src.offsetHeight;
    const zoom = Math.min((innerHeight - 70) / h, (innerWidth - 140) / w, 1.6);
    const wrap = document.createElement('div');
    wrap.className = render.className.replace(/\bready\b/, '') + ' bk-lb-page';
    wrap.innerHTML = '<div class="pagedjs_pages"></div>';
    wrap.firstChild.style.cssText = `zoom:${zoom};counter-reset:page ${n}`;
    wrap.firstChild.append(copy);
    lb.querySelector('.bk-lb-stage').replaceChildren(wrap);
    lb.querySelector('.bk-lb-num').textContent = `Page ${n + 1} of ${all.length}`;
    lb.querySelector('.bk-lb-prev').disabled = n === 0;
    lb.querySelector('.bk-lb-next').disabled = n === all.length - 1;
    lb.setAttribute('aria-label', `Page ${n + 1}`);
    lb.querySelector('.lightbox-close').focus();
  }
  pagesBox.addEventListener('click', (e) => {
    const pg = e.target.closest('.pagedjs_page');
    if (!pg) return;
    e.preventDefault();
    showPage(shownPages().indexOf(pg));
  });

  $('#bkSave').onclick = async () => {
    while (job || timer) await new Promise((r) => setTimeout(r, 100));
    if (!pagesBox.querySelector(':scope > .bk-render > .pagedjs_pages')) return;
    // The browser names the PDF after the page's title. Safari reads it after
    // print() returns, so it's put back once printing is over.
    const title = document.title;
    document.title = single ? single.title : w.name;
    restoreTitle = () => { document.title = title; restoreTitle = null; };
    addEventListener('afterprint', restoreTitle, { once: true });
    window.print();
  };
  let restoreTitle = null;

  drawSide();
  draw();
  state.cleanup = () => {
    closeLB();
    if (restoreTitle) { removeEventListener('afterprint', restoreTitle); restoreTitle = null; }
    clearTimeout(timer);
    if (job) job.id = 'stale';
    document.body.classList.remove('bk-on');
    pagedStyles().forEach((el) => el.remove());
  };
}
