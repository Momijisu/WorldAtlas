// Books: a world's articles, maps and timeline laid out as pages to save as a
// PDF (the Book page, js/views/book.js, previews and prints them with Paged.js).
//
// What goes in is kept with the world as world.book, so it syncs:
//   look, page          'tome' | 'ink' | 'app', 'letter' | 'a4'
//   texture             false: plain pages for a look with a texture (the Fantasy book's parchment)
//   parts               { cover, toc, maps, timeline, pictures, rels, versions, ownPages, typePage, index }
//                       (typePage: each template's articles start on a new page)
//   order               { types: [type, …], arts: { type: [articleId, …] } }: the
//                       order chosen for templates, and for articles within one;
//                       those not listed (new ones) follow in the usual order
//   own                 { articleId | mapId: true | false }: starts on a page of its
//                       own that nothing else shares, against the default (articles
//                       share pages unless ownPages is on; maps have their own)
//   mapPlace            'top' | 'column' | 'page': where a map attached to an
//                       article goes: across the top of it, in one column of it
//                       (the default), or on a page of its own after it
//   place               { mapId: 'top' | 'column' | 'page' | 'spread' }: one map's
//                       place, against mapPlace; 'spread' (any map, in an article
//                       or not): across two facing pages, from a left-hand one
//   skipTypes           templates left out
//   picks               { articleId: true | false }: an article ticked or unticked
//                       against its template's choice (empty ones start unticked)
//   skipMaps            maps left out
//   dropType, dropArt   { type | articleId: [heading, …] }: sections left out of
//                       every article of a template, or of one article
// Secrets & GM notes are never kept: each export starts without them.
import * as store from './store.js';
import { TYPES, sectionsOf } from './store.js';
import { codexOf, familyOf, parentOf } from './templates.js';
import { render, renderInline, spaceHeadings, plain } from './markdown.js';
import { calendarOf, articleDateText, sortKey } from './calendar.js';
import { relationsOf, REL_TYPES, fieldsWithRelations } from './relations.js';
import { versionsOf, versionView } from './versions.js';
import { itemTitle, linkedArticle, pinNumbers, layersOf, layerName, MARKER_SHAPES, MARKER_STYLES } from './views/maps.js';
import { centroid } from './mapview.js';
import { esc } from './util.js';
import { icon } from './icons.js';

// The looks a book can have. Each is a stylesheet in css/print/, on top of
// css/print/base.css; a look of your own would be one more entry.
export const LOOKS = {
  tome: { label: 'Fantasy book', css: 'css/print/tome.css', page: 'a4', texture: 'Parchment texture' },
  ink: { label: 'Ink-friendly', css: 'css/print/ink.css', page: 'a4' },
  app: { label: 'As in the app', css: 'css/print/app.css', page: 'a4' },
};
export const PAGES = { a4: 'A4', letter: 'Letter' };
export const PARTS = { cover: 'Cover', toc: 'Contents', maps: 'Maps and keys', timeline: 'Timeline', index: 'Index', pictures: 'Pictures', rels: 'Relationships', versions: 'Every version', ownPages: 'Every article on a page of its own', typePage: 'Each template starts a new page' };
const PART_DEFAULTS = { cover: true, toc: true, maps: true, timeline: false, index: true, pictures: true, rels: true, versions: false, ownPages: false, typePage: true };

export function bookSettings(w) {
  const b = w?.book || {};
  const look = Object.hasOwn(LOOKS, b.look) ? b.look : 'tome';
  const { newPage, ...parts } = b.parts || {}; // newPage: before pages were shared, every article had its own
  return {
    look,
    page: Object.hasOwn(PAGES, b.page) ? b.page : LOOKS[look].page,
    texture: b.texture !== false,
    parts: { ...PART_DEFAULTS, ...parts },
    own: { ...(b.own || {}) },
    mapPlace: Object.hasOwn(PLACES, b.mapPlace) ? b.mapPlace : 'column',
    place: { ...(b.place || {}) },
    order: { types: [...(b.order?.types || [])], arts: structuredClone(b.order?.arts || {}) },
    skipTypes: [...(b.skipTypes || [])],
    picks: { ...(b.picks || {}) },
    skipMaps: [...(b.skipMaps || [])],
    dropType: structuredClone(b.dropType || {}),
    dropArt: structuredClone(b.dropArt || {}),
  };
}

const norm = (s) => String(s || '').replace(/[*_`~]/g, '').trim().toLowerCase();
export const isEmpty = (a) => !a.summary?.trim() && !a.body?.trim() && !a.image && !Object.values(a.fields || {}).some((v) => String(v ?? '').trim());

// The templates as the world's sidebar lists them (sub-templates, like
// Settlements under Locations, with their parent), each with its articles A–Z;
// given a book's settings, in the order chosen for it (s.order).
export function categories(wid, s = null) {
  const w = store.world(wid);
  const arts = store.articlesOf(wid);
  const cats = codexOf(w, arts, { all: true }).map(([type, t]) => ({
    type, t, articles: ordered(arts.filter((a) => familyOf(type).includes(a.type)).sort((x, y) => x.title.localeCompare(y.title)), (a) => a.id, s?.order.arts[type]),
  })).filter((c) => c.articles.length);
  return ordered(cats, (c) => c.type, s?.order.types);
}
// The list with those named in order first (in that order), the rest after as they were.
function ordered(list, key, order) {
  if (!order?.length) return list;
  const at = new Map(order.map((k, i) => [k, i]));
  return list.map((x, i) => [x, at.get(key(x)) ?? order.length + i]).sort((x, y) => x[1] - y[1]).map(([x]) => x);
}

export const included = (s, a) => s.picks[a.id] ?? (!s.skipTypes.includes(parentOf(a.type)) && !isEmpty(a));

// An article's headings, outside code: [{ level, text }].
export function headingList(body) {
  const out = [];
  let fence = null;
  for (const line of spaceHeadings(body).split('\n')) {
    const f = line.match(/^ {0,3}(```|~~~)/);
    if (f) { fence = fence ? (fence === f[1] ? null : fence) : f[1]; continue; }
    if (fence) continue;
    const m = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (m) out.push({ level: m[1].length, text: m[2].trim() });
  }
  return out;
}

// The headings used across a template's articles: [{ text, level, count }].
export function typeHeadings(articles) {
  const seen = new Map();
  for (const a of articles) {
    const mine = new Set();
    for (const h of headingList(a.body)) {
      const k = norm(h.text);
      if (mine.has(k)) continue;
      mine.add(k);
      const e = seen.get(k) || seen.set(k, { text: h.text, level: h.level, count: 0 }).get(k);
      e.count++;
      e.level = Math.min(e.level, h.level);
    }
  }
  return [...seen.values()];
}

// The text without the sections under the given headings (each down to the
// next heading of the same level or higher).
export function dropSections(body, names) {
  if (!names.size) return body;
  const out = [];
  let fence = null, cut = 0; // cut: the level being left out, 0 when none
  for (const line of spaceHeadings(body).split('\n')) {
    const f = line.match(/^ {0,3}(```|~~~)/);
    if (f) fence = fence ? (fence === f[1] ? null : fence) : f[1];
    const m = !fence && !f && line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (m) {
      const level = m[1].length;
      if (cut && level <= cut) cut = 0;
      if (!cut && names.has(norm(m[2]))) cut = level;
    }
    if (!cut) out.push(line);
  }
  return out.join('\n');
}

export const droppedFor = (s, a) => new Set([...(s.dropType[parentOf(a.type)] || []), ...(s.dropArt[a.id] || [])].map(norm));

// Whether an article or map starts on a page that nothing else shares.
export const ownPage = (s, x, isMap = false) => s.own[x.id] ?? (isMap || s.parts.ownPages);
export const PLACES = { top: 'Across the top', column: 'In one column', page: 'On its own page', spread: 'Across two pages' };
export const placeOf = (s, m) => (Object.hasOwn(PLACES, s.place[m.id]) ? s.place[m.id] : s.mapPlace);

// What the book holds, in order: { articles, maps, withArticle, appendix }.
// A map goes with the first article in the book it's attached to
// (withArticle: articleId → [maps]): at its top, or on a page of its own after
// it. The rest go at the back (appendix).
export function contents(wid, s, only) {
  const articles = only ? [store.article(only)].filter(Boolean)
    : categories(wid, s).flatMap((c) => c.articles.filter((a) => included(s, a)));
  const maps = only || !s.parts.maps ? [] : store.mapsOf(wid).filter((m) => !s.skipMaps.includes(m.id)).sort((x, y) => x.name.localeCompare(y.name));
  const withArticle = new Map(), placed = new Set();
  for (const a of articles) {
    const m = a.mapId && maps.find((x) => x.id === a.mapId);
    if (!m || placed.has(m.id)) continue;
    placed.add(m.id);
    withArticle.set(a.id, [m]);
  }
  return { articles, maps, withArticle, appendix: maps.filter((m) => !placed.has(m.id)) };
}

// The world's name, at the start of each part, for the looks' running heads
// and footers (string(world)).
const nameTag = (wid) => `<span class="pb-name">${esc(store.world(wid)?.name || '')}</span>`;
const ID = (a) => 'pa-' + a.id;
const MID = (m) => 'pm-' + m.id;

function infobox(wid, a, s, cal) {
  const t = TYPES[a.type] || TYPES.article;
  const rels = relationsOf(a, { named: true });
  const { fields } = fieldsWithRelations(t.fields, a.fields || {}, rels, t.fill);
  const sections = sectionsOf(a.type, fields);
  const date = articleDateText(cal, a);
  const pic = s.parts.pictures && a.image;
  if (!pic && !date && !sections.some((x) => x.entries.length)) return '';
  return `<aside class="pa-box">
    ${pic ? `<img class="pa-pic" data-img="${esc(a.image)}" alt="">` : ''}
    <dl>${(() => {
      // .top: a row with no rule above it (the box's first, or one under a
      // section's name). Marked here: Paged.js turns a "+" in a selector
      // into one that the looks' own rules outweigh.
      let first = true;
      const row = (k, v) => { const c = first ? ' class="top"' : ''; first = false; return `<dt${c}>${k}</dt><dd${c}>${v}</dd>`; };
      return `${date ? row('Date', esc(date)) : ''}${sections.map((sec) => {
        const head = sections.length > 1 && sec.entries.length ? `<div class="ib-sec${first ? ' top' : ''}">${esc(sec.name)}</div>` : '';
        if (head) first = true;
        return head + sec.entries.map(([k, v]) => row(esc(k), renderInline(v, wid))).join('');
      }).join('')}`;
    })()}</dl>
    ${(a.tags || []).length ? `<div class="pa-tags">${a.tags.map((x) => '#' + esc(x)).join(' ')}</div>` : ''}
  </aside>`;
}

function articleHTML(wid, art, s, cal, gm, topMaps = '', first = false) {
  const t = TYPES[art.type] || TYPES.article;
  const drop = droppedFor(s, art);
  const vers = versionsOf(art);
  const { shown: a, version } = versionView(art, null);
  const body = (src) => (src?.trim() ? `<div class="prose">${render(dropSections(src, drop), wid)}</div>` : '');
  const rels = s.parts.rels ? relationsOf(art, { named: true }) : [];
  const others = s.parts.versions && vers ? vers.filter((v) => v !== version) : [];
  const box = infobox(wid, a, s, cal);
  const lead = a.summary ? `<p class="lead">${renderInline(a.summary, wid)}</p>` : '';
  // The title is kept with what follows it (a map at the top, the infobox, or
  // else the summary), so it never ends a column or page on its own.
  // The article's link target is its opening, not the section: if the opening
  // moves on to the next page, links and page numbers follow it there.
  return `<section class="pa${ownPage(s, art) ? ' own' : ''}${first ? ' type-start' : ''}">
    <div class="pa-open${/class="pa-map"/.test(topMaps) ? ' wide' : ''}" id="${ID(art)}"><header class="pa-head">${nameTag(wid)}<div class="pa-type">${esc(t.label)}${vers ? ` · ${esc(version.name || '')}` : ''}</div><h1>${esc(a.title)}</h1>
      ${a.aliases?.length ? `<div class="pa-aka">Also known as ${a.aliases.map((x) => `<b>${esc(x)}</b>`).join(', ')}</div>` : ''}</header>
    ${topMaps || box || lead}</div>
    ${topMaps ? box + lead : box ? lead : ''}
    ${body(a.body)}
    ${others.map((v) => {
      const { shown } = versionView(art, v.id);
      return `<div class="pa-ver"><h2>${esc(v.name || 'Untitled')}${v.when ? ` <small>${esc(v.when)}</small>` : ''}</h2>
        ${v.summary ? `<p class="lead">${renderInline(v.summary, wid)}</p>` : ''}${body(shown.body)}</div>`;
    }).join('')}
    ${gm && art.gmNotes?.trim() ? `<div class="pa-secret"><div class="pa-secret-h">${icon('lock-simple')} Secrets &amp; GM notes</div><div class="prose no-dropcap">${render(art.gmNotes, wid)}</div></div>` : ''}
    ${rels.length ? `<div class="pa-rels"><h4>Relationships</h4><p>${rels.map((r) => `${esc(REL_TYPES[r.type].label)} ${r.other ? `<a href="#/w/${wid}/a/${r.other.id}">${esc(r.other.title)}</a>` : esc(r.name)}`).join(' · ')}</p></div>` : ''}
  </section>`;
}

// A map as the map page shows it: its picture with the places and regions drawn
// over it in the map's own marker shape, style and colours (the app's own
// marker classes, from css/maps.css), names on the picture where the map shows
// names, then its key grouped as on the map page. Hidden places and regions
// aren't drawn (the picture names them already) but stay in the key.
// top: in the article it's attached to, under its title: 'top' across the
// columns, 'column' in one of them.
export const isSpread = (s, m) => s.place[m.id] === 'spread';

function mapHTML(wid, m, s, label, { attached = false, top = null } = {}) {
  if (!top && isSpread(s, m)) return spreadHTML(wid, m, s, label);
  return `${top ? `<div class="pa-map${top === 'column' ? ' in-col' : ''}" id="${MID(m)}"><div class="pm-top">` : `<section class="pm${attached || ownPage(s, m, true) ? ' own' : ''}" id="${MID(m)}">${nameTag(wid)}<div class="pm-top"><div class="pa-type">${label}</div><h1>${esc(m.name)}</h1>`}
    ${mapBox(wid, m)}</div>
    ${mapKey(wid, m)}
  ${top ? '</div>' : '</section>'}`;
}

// A map across two facing pages: its title and the left half of the picture
// on a left-hand page, the right half (and the key) on the right-hand page
// opposite. Each half is drawn with only its own places and names, so nothing
// crosses the edge of a page. The picture's shape (--r) is set once it's loaded.
function spreadHTML(wid, m, s, label) {
  return `<section class="pm spread" id="${MID(m)}">${nameTag(wid)}
    <div class="pm-half left"><div class="pm-spread-head"><div class="pa-type">${label}</div><h1>${esc(m.name)}</h1></div>${mapBox(wid, m, 'left')}</div>
    <div class="pm-half right"><div class="pm-spread-head"></div>${mapBox(wid, m, 'right')}${mapKey(wid, m)}</div>
  </section>`;
}

// The map's picture with its places, regions and names drawn over it; half:
// 'left' or 'right' for one half of it.
function mapBox(wid, m, half = null) {
  const numbered = m.pinStyle === 'numbers';
  const nums = pinNumbers(m);
  const regions = (m.regions || []).filter((r) => r.points?.length > 2);
  const shape = Object.hasOwn(MARKER_SHAPES, m.pinShape) ? m.pinShape : 'pin';
  const finish = Object.hasOwn(MARKER_STYLES, m.pinFinish) ? m.pinFinish : 'colour';
  const inHalf = (x) => !half || (half === 'left' ? x < 0.5 : x >= 0.5);
  const hx = (x) => (half === 'left' ? x * 2 : half === 'right' ? x * 2 - 1 : x);
  const at = (x, y) => `left:${(hx(x) * 100).toFixed(2)}%;top:${(y * 100).toFixed(2)}%`;
  const mark = (p) => (numbered ? `<b>${nums.get(p.id)}</b>` : icon(p.icon || 'map-pin'));
  const view = half === 'left' ? '0 0 50 100' : half === 'right' ? '50 0 50 100' : '0 0 100 100';
  return `<div class="pm-img map-box${half ? ' ' + half : ''}"${shape === 'pin' ? '' : ` data-shape="${shape}"`}${finish === 'colour' ? '' : ` data-finish="${finish}"`}><img data-img="${esc(m.image)}" alt="">
      <svg class="map-regions" viewBox="${view}" preserveAspectRatio="none" aria-hidden="true">${regions.filter((r) => !r.hide).map((r) => `<polygon class="region region-${['outline', 'hidden'].includes(r.fill) ? r.fill : 'solid'}" points="${r.points.map(([x, y]) => `${(x * 100).toFixed(2)},${(y * 100).toFixed(2)}`).join(' ')}" style="--rc:${esc(r.color || '#c4a46a')}"/>`).join('')}</svg>
      <div class="map-labels">${regions.filter((r) => !r.hide && itemTitle(r)).map((r) => [r, centroid(r.points)]).filter(([, [x]]) => inHalf(x)).map(([r, [x, y]]) => `<div class="region-label" style="${at(x, y)}">${esc(itemTitle(r))}</div>`).join('')}</div>
      <div class="map-pins">${(m.pins || []).filter((p) => !p.hide && inHalf(p.x)).map((p) => `<span class="pin${numbered ? ' numbered' : ''}" style="${at(p.x, p.y)};--pin:${esc(p.color || '#c4553b')}"><span class="pin-badge"><span class="mk-fill"></span>${mark(p)}</span>${!numbered && itemTitle(p) ? `<span class="pin-label">${esc(itemTitle(p))}</span>` : ''}</span>`).join('')}</div></div>`;
}

// The map's key, grouped by layer as on the map page.
function mapKey(wid, m) {
  const numbered = m.pinStyle === 'numbers';
  const nums = pinNumbers(m);
  const pins = m.pins || [];
  const regions = (m.regions || []).filter((r) => r.points?.length > 2);
  const mark = (p) => (numbered ? `<b>${nums.get(p.id)}</b>` : icon(p.icon || 'map-pin'));
  const name = (it) => {
    const a = linkedArticle(wid, it);
    return a ? `<a href="#/w/${wid}/a/${a.id}">${esc(itemTitle(it) || a.title)}</a>` : esc(itemTitle(it) || 'Untitled');
  };
  const groups = layersOf(m).map((l) => ({
    l, items: [...pins.filter((p) => (p.layer || '') === l).map((it) => ({ it, kind: 'pin' })), ...regions.filter((r) => (r.layer || '') === l).map((it) => ({ it, kind: 'region' }))],
  })).filter((g) => g.items.length);
  return groups.length ? `<div class="pm-key">${groups.map((g) => `<div class="pm-group">${groups.length > 1 ? `<div class="pm-gname">${esc(layerName(g.l))}</div>` : ''}<ul>
      ${g.items.map(({ it, kind }) => `<li><span class="key-num${kind === 'region' ? ' region' : ''}${it.hide ? ' off' : ''}" style="--pin:${esc(it.color || (kind === 'region' ? '#c4a46a' : '#c4553b'))}">${kind === 'region' ? icon('polygon') : mark(it)}</span><span>${name(it)}</span></li>`).join('')}</ul></div>`).join('')}</div>` : '';
}

function timelineHTML(wid, articles, cal) {
  const dated = articles.filter((a) => isFinite(sortKey(cal, a))).sort((x, y) => sortKey(cal, x) - sortKey(cal, y));
  if (!dated.length) return '';
  return `<section class="ptl" id="p-timeline">${nameTag(wid)}<h1>Timeline</h1>
    <dl>${dated.map((a) => `<dt>${esc(articleDateText(cal, a))}</dt><dd><a href="#/w/${wid}/a/${a.id}">${esc(a.title)}</a>${a.summary ? ` <span>${esc(plain(a.summary, 140))}</span>` : ''}</dd>`).join('')}</dl></section>`;
}

// The articles in order. Those that share pages are set one after another in
// one flow (.pa-run), so a look with columns runs them on through its columns
// like a book; one with a page of its own, one with a map across its top (or a
// single article's PDF) stands alone, and so does a map on a page of its own
// after its article.
function articlesHTML(wid, articles, s, cal, gm, withArticle, single) {
  let out = '', run = '', runStart = false, type = null;
  const end = () => { if (run) out += `<div class="pa-run${runStart ? ' type-start' : ''}">${run}</div>`; run = ''; runStart = false; };
  for (const a of articles) {
    // With typePage, each template's first article starts a new page (.type-start).
    const first = !single && s.parts.typePage && type !== null && parentOf(a.type) !== type;
    type = parentOf(a.type);
    if (first) end();
    const own = (withArticle.get(a.id) || []).filter((m) => ['page', 'spread'].includes(placeOf(s, m)));
    const top = (withArticle.get(a.id) || []).filter((m) => !own.includes(m));
    const alone = single || ownPage(s, a) || top.some((m) => placeOf(s, m) === 'top');
    const html = articleHTML(wid, a, s, cal, gm, top.map((m) => mapHTML(wid, m, s, '', { top: placeOf(s, m) })).join(''), first && alone);
    // A map across the top of an article spans both columns, which it can't do
    // from partway down a column: that article stands alone (sharing the page).
    if (alone) { end(); out += html; } else { if (first) runStart = true; run += html; }
    if (own.length) { end(); out += own.map((m) => mapHTML(wid, m, s, 'Map', { attached: true })).join(''); }
  }
  end();
  return out;
}

// The index at the back: every article (under its title and each other name)
// and map, A–Z under their letters, with the page each starts on.
function indexHTML(wid, articles, maps) {
  const entries = [
    ...articles.flatMap((a) => [
      { name: a.title, href: ID(a), kind: (TYPES[a.type] || TYPES.article).label },
      ...(a.aliases || []).filter((x) => x.trim() && x.trim().toLowerCase() !== a.title.toLowerCase()).map((x) => ({ name: x.trim(), href: ID(a), see: a.title })),
    ]),
    ...maps.map((m) => ({ name: m.name, href: MID(m), kind: 'Map' })),
  ].sort((x, y) => x.name.localeCompare(y.name, undefined, { sensitivity: 'base' }));
  if (!entries.length) return '';
  const letter = (e) => { const c = e.name.normalize('NFD')[0]?.toUpperCase() || '#'; return /[A-Z]/.test(c) ? c : '#'; };
  const groups = [];
  for (const e of entries) {
    const last = groups.at(-1);
    if (last?.letter === letter(e)) last.list.push(e); else groups.push({ letter: letter(e), list: [e] });
  }
  return `<section class="pix" id="p-index">${nameTag(wid)}<div class="pa-type">Appendix</div><h1>Index</h1>
    ${groups.map((g) => `<div class="pix-group"><h3>${g.letter}</h3><ol>${g.list.map((e) => `<li><a href="#${e.href}"><span>${esc(e.name)}${e.see ? ` <em>see ${esc(e.see)}</em>` : e.kind ? ` <small>${esc(e.kind)}</small>` : ''}</span><i></i></a></li>`).join('')}</ol></div>`).join('')}
  </section>`;
}

// The book as a DOM tree, ready for Paged.js. only: a single article's id.
// gm: include Secrets & GM notes.
export async function buildBook(wid, s, { only = null, gm = false } = {}) {
  const w = store.world(wid);
  const cal = calendarOf(w);
  const { articles, maps, withArticle, appendix } = contents(wid, s, only);
  const single = !!only;
  const parts = single ? { ...s.parts, cover: false, toc: false, timeline: false, index: false } : s.parts;
  const ix = parts.index ? indexHTML(wid, articles, maps) : '';
  const tl = parts.timeline ? timelineHTML(wid, articles, cal) : '';
  const groups = [];
  for (const a of articles) {
    const last = groups.at(-1);
    if (last?.type === parentOf(a.type)) last.list.push(a); else groups.push({ type: parentOf(a.type), list: [a] });
  }
  const entry = (href, text) => `<li><a href="#${href}"><span>${esc(text)}</span><i></i></a></li>`;
  const root = document.createElement('div');
  root.className = `book look-${s.look} page-${s.page}`;
  root.innerHTML = `
    ${parts.cover ? `<section class="pc">${w.image && parts.pictures ? `<div class="pc-img" data-bg="${esc(w.image)}"></div>` : ''}
      <div class="pc-text"><h1>${esc(w.name)}</h1><div class="pc-rule"><span></span></div>${w.subtitle ? `<p>${esc(w.subtitle)}</p>` : ''}</div></section>` : ''}
    ${parts.toc && (articles.length || maps.length) ? `<section class="pt">${nameTag(wid)}<h1>Contents</h1>
      <ol>${groups.map((g) => entry(ID(g.list[0]), (TYPES[g.type] || TYPES.article).plural)).join('')}
        ${tl ? entry('p-timeline', 'Timeline') : ''}</ol>
      ${appendix.length || ix ? `<h3>Appendix</h3><ol>${appendix.length ? entry(MID(appendix[0]), 'Maps') : ''}${ix ? entry('p-index', 'Index') : ''}</ol>` : ''}
    </section>` : ''}
    ${articlesHTML(wid, articles, s, cal, gm, withArticle, single)}
    ${tl}
    ${appendix.map((m) => mapHTML(wid, m, s, 'Appendix · Map')).join('')}
    ${ix}`;
  const inBook = new Set(articles.map((a) => a.id));
  const mapsIn = new Set(maps.map((m) => m.id));
  // Links to what's in the book jump to its page; others become plain text.
  for (const l of root.querySelectorAll('a[href]')) {
    const href = l.getAttribute('href');
    if (/^#p[a-z]*-/.test(href)) continue;
    const art = href.match(/^#\/w\/[^/]+\/a\/([^/?]+)/)?.[1];
    const map = href.match(/^#\/w\/[^/]+\/m\/([^/?]+)/)?.[1];
    if (art && inBook.has(art)) l.setAttribute('href', '#pa-' + art);
    else if (map && mapsIn.has(map)) l.setAttribute('href', '#pm-' + map);
    else if (/^(https?:|mailto:)/.test(href)) continue;
    else { l.replaceWith(Object.assign(document.createElement('span'), { className: l.className.replace(/\bwikilink\b/, 'wl'), innerHTML: l.innerHTML })); continue; }
    l.removeAttribute('title');
    l.removeAttribute('data-create');
  }
  for (const d of root.querySelectorAll('details')) d.open = true;
  // A heading is kept with the paragraph (or list, table…) after it: Paged.js
  // doesn't keep them together inside columns by itself.
  for (const h of root.querySelectorAll('.pa .prose > :is(h1, h2, h3, h4, h5, h6)')) {
    const next = h.nextElementSibling;
    if (!next || /^H\d$/.test(next.tagName)) continue;
    const keep = document.createElement('div');
    keep.className = 'keep';
    h.before(keep);
    keep.append(h, next);
  }
  // Reading tools (search, roll, dice buttons) have no place on paper.
  for (const el of root.querySelectorAll('.wa-table-bar, .wa-roll-result, .roll-btn, .dice-out, .excerpt-source svg')) el.remove();
  for (const b of root.querySelectorAll('button')) b.replaceWith(Object.assign(document.createElement('span'), { className: b.className, innerHTML: b.innerHTML }));
  for (const i of root.querySelectorAll('input:not([type=checkbox])')) i.remove();
  await pictures(root);
  // A map across two pages is fitted to its picture's shape.
  for (const sp of root.querySelectorAll('.pm.spread')) {
    const img = sp.querySelector('img');
    if (img?.naturalWidth) sp.style.setProperty('--r', (img.naturalWidth / img.naturalHeight).toFixed(4));
  }
  return { root, articles, maps };
}

// Pictures come from the device's image store; wait for each, so pages are
// laid out with their real sizes.
async function pictures(root) {
  const loads = [];
  for (const el of root.querySelectorAll('[data-img]')) {
    const url = await store.imageURL(el.dataset.img);
    if (!url) { el.remove(); continue; }
    el.src = url;
    loads.push(el.decode().catch(() => {}));
  }
  for (const el of root.querySelectorAll('[data-bg]')) {
    const url = await store.imageURL(el.dataset.bg);
    if (url) el.style.backgroundImage = `url("${url}")`; else el.remove();
  }
  await Promise.all(loads);
}

// The page size chosen: the looks set everything else.
export const pageCSS = (s) => `@page { size: ${s.page === 'a4' ? 'A4' : 'Letter'}; }`;
