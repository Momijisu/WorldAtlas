// Books: a world's articles, maps and timeline laid out as pages to save as a
// PDF (the Book page, js/views/book.js, previews and prints them with Paged.js).
//
// What goes in is kept with the world as world.book, so it syncs:
//   look, page          'tome' | 'ink' | 'app', 'letter' | 'a4'
//   texture             false: plain pages for a look with a texture (the Fantasy book's parchment)
//   parts               { cover, toc, maps, timeline, pictures, rels, versions, newPage }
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
import { itemTitle, linkedArticle, pinNumbers } from './views/maps.js';
import { esc } from './util.js';
import { icon } from './icons.js';

// The looks a book can have. Each is a stylesheet in css/print/, on top of
// css/print/base.css; a look of your own would be one more entry.
export const LOOKS = {
  tome: { label: 'Fantasy book', css: 'css/print/tome.css', page: 'letter', texture: 'Parchment texture' },
  ink: { label: 'Ink-friendly', css: 'css/print/ink.css', page: 'a4' },
  app: { label: 'As in the app', css: 'css/print/app.css', page: 'a4' },
};
export const PAGES = { letter: 'Letter', a4: 'A4' };
export const PARTS = { cover: 'Cover', toc: 'Contents', maps: 'Maps and keys', timeline: 'Timeline', pictures: 'Pictures', rels: 'Relationships', versions: 'Every version', newPage: 'A new page for each article' };
const PART_DEFAULTS = { cover: true, toc: true, maps: true, timeline: false, pictures: true, rels: true, versions: false, newPage: true };

export function bookSettings(w) {
  const b = w?.book || {};
  const look = Object.hasOwn(LOOKS, b.look) ? b.look : 'tome';
  return {
    look,
    page: Object.hasOwn(PAGES, b.page) ? b.page : LOOKS[look].page,
    texture: b.texture !== false,
    parts: { ...PART_DEFAULTS, ...(b.parts || {}) },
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
// Settlements under Locations, with their parent), each with its articles A–Z.
export function categories(wid) {
  const w = store.world(wid);
  const arts = store.articlesOf(wid);
  return codexOf(w, arts, { all: true }).map(([type, t]) => ({
    type, t, articles: arts.filter((a) => familyOf(type).includes(a.type)).sort((x, y) => x.title.localeCompare(y.title)),
  })).filter((c) => c.articles.length);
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

// What the book holds, in order: { articles, maps }.
export function contents(wid, s, only) {
  const articles = only ? [store.article(only)].filter(Boolean)
    : categories(wid).flatMap((c) => c.articles.filter((a) => included(s, a)));
  const maps = only || !s.parts.maps ? [] : store.mapsOf(wid).filter((m) => !s.skipMaps.includes(m.id)).sort((x, y) => x.name.localeCompare(y.name));
  return { articles, maps };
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
    <dl>${date ? `<dt>Date</dt><dd>${esc(date)}</dd>` : ''}
    ${sections.map((sec) => `${sections.length > 1 && sec.entries.length ? `<div class="ib-sec">${esc(sec.name)}</div>` : ''}${sec.entries.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${renderInline(v, wid)}</dd>`).join('')}`).join('')}</dl>
    ${(a.tags || []).length ? `<div class="pa-tags">${a.tags.map((x) => '#' + esc(x)).join(' ')}</div>` : ''}
  </aside>`;
}

function articleHTML(wid, art, s, cal, gm) {
  const t = TYPES[art.type] || TYPES.article;
  const drop = droppedFor(s, art);
  const vers = versionsOf(art);
  const { shown: a, version } = versionView(art, null);
  const body = (src) => (src?.trim() ? `<div class="prose">${render(dropSections(src, drop), wid)}</div>` : '');
  const rels = s.parts.rels ? relationsOf(art, { named: true }) : [];
  const others = s.parts.versions && vers ? vers.filter((v) => v !== version) : [];
  return `<section class="pa" id="${ID(art)}">
    <header class="pa-head">${nameTag(wid)}<div class="pa-type">${esc(t.label)}${vers ? ` · ${esc(version.name || '')}` : ''}</div><h1>${esc(a.title)}</h1>
      ${a.aliases?.length ? `<div class="pa-aka">Also known as ${a.aliases.map((x) => `<b>${esc(x)}</b>`).join(', ')}</div>` : ''}</header>
    ${infobox(wid, a, s, cal)}
    ${a.summary ? `<p class="lead">${renderInline(a.summary, wid)}</p>` : ''}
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

// A map on its own page: its picture with numbered places and outlined
// regions drawn over it (not hidden ones: the picture already names them),
// then the key.
function mapHTML(wid, m) {
  const nums = pinNumbers(m);
  const pins = m.pins || [];
  const regions = (m.regions || []).filter((r) => r.points?.length > 2);
  const name = (it) => {
    const a = linkedArticle(wid, it);
    return a ? `<a href="#/w/${wid}/a/${a.id}">${esc(itemTitle(it) || a.title)}</a>` : esc(itemTitle(it) || 'Untitled');
  };
  return `<section class="pm" id="${MID(m)}">${nameTag(wid)}<h1>${esc(m.name)}</h1>
    <div class="pm-img"><img data-img="${esc(m.image)}" alt="">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${regions.filter((r) => !r.hide).map((r) => `<polygon points="${r.points.map(([x, y]) => `${(x * 100).toFixed(2)},${(y * 100).toFixed(2)}`).join(' ')}" style="--c:${esc(r.color || '#9b2f1e')}"/>`).join('')}</svg>
      ${pins.filter((p) => !p.hide).map((p) => `<span class="pm-pin" style="left:${(p.x * 100).toFixed(2)}%;top:${(p.y * 100).toFixed(2)}%">${nums.get(p.id)}</span>`).join('')}</div>
    ${pins.length || regions.length ? `<ul class="pm-key">
      ${pins.map((p) => `<li><b class="pm-n${p.hide ? ' on-map' : ''}">${p.hide ? '' : nums.get(p.id)}</b>${name(p)}</li>`).join('')}
      ${regions.map((r) => `<li><b class="pm-sw" style="--c:${esc(r.color || '#9b2f1e')}"></b>${name(r)}</li>`).join('')}</ul>` : ''}
  </section>`;
}

function timelineHTML(wid, articles, cal) {
  const dated = articles.filter((a) => isFinite(sortKey(cal, a))).sort((x, y) => sortKey(cal, x) - sortKey(cal, y));
  if (!dated.length) return '';
  return `<section class="ptl" id="p-timeline">${nameTag(wid)}<h1>Timeline</h1>
    <dl>${dated.map((a) => `<dt>${esc(articleDateText(cal, a))}</dt><dd><a href="#/w/${wid}/a/${a.id}">${esc(a.title)}</a>${a.summary ? ` <span>${esc(plain(a.summary, 140))}</span>` : ''}</dd>`).join('')}</dl></section>`;
}

// The book as a DOM tree, ready for Paged.js. only: a single article's id.
// gm: include Secrets & GM notes.
export async function buildBook(wid, s, { only = null, gm = false } = {}) {
  const w = store.world(wid);
  const cal = calendarOf(w);
  const { articles, maps } = contents(wid, s, only);
  const single = !!only;
  const parts = single ? { ...s.parts, cover: false, toc: false, timeline: false } : s.parts;
  const tl = parts.timeline ? timelineHTML(wid, articles, cal) : '';
  const groups = [];
  for (const a of articles) {
    const last = groups.at(-1);
    if (last?.type === parentOf(a.type)) last.list.push(a); else groups.push({ type: parentOf(a.type), list: [a] });
  }
  const entry = (href, text) => `<li><a href="#${href}"><span>${esc(text)}</span><i></i></a></li>`;
  const root = document.createElement('div');
  root.className = `book look-${s.look} page-${s.page}${parts.newPage ? '' : ' run-on'}`;
  root.innerHTML = `
    ${parts.cover ? `<section class="pc">${w.image && parts.pictures ? `<div class="pc-img" data-bg="${esc(w.image)}"></div>` : ''}
      <div class="pc-text"><h1>${esc(w.name)}</h1><div class="pc-rule"><span></span></div>${w.subtitle ? `<p>${esc(w.subtitle)}</p>` : ''}</div></section>` : ''}
    ${parts.toc && (articles.length || maps.length) ? `<section class="pt">${nameTag(wid)}<h1>Contents</h1>
      ${maps.length ? `<h3>Maps</h3><ol>${maps.map((m) => entry(MID(m), m.name)).join('')}</ol>` : ''}
      ${groups.map((g) => `<h3>${esc((TYPES[g.type] || TYPES.article).plural)}</h3><ol>${g.list.map((a) => entry(ID(a), a.title)).join('')}</ol>`).join('')}
      ${tl ? `<h3>Chronicle</h3><ol>${entry('p-timeline', 'Timeline')}</ol>` : ''}
    </section>` : ''}
    ${maps.map((m) => mapHTML(wid, m)).join('')}
    ${articles.map((a) => articleHTML(wid, a, s, cal, gm)).join('')}
    ${tl}`;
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
  // Reading tools (search, roll, dice buttons) have no place on paper.
  for (const el of root.querySelectorAll('.wa-table-bar, .wa-roll-result, .roll-btn, .dice-out, .excerpt-source svg')) el.remove();
  for (const b of root.querySelectorAll('button')) b.replaceWith(Object.assign(document.createElement('span'), { className: b.className, innerHTML: b.innerHTML }));
  for (const i of root.querySelectorAll('input:not([type=checkbox])')) i.remove();
  await pictures(root);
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
