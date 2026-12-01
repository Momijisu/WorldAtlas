// Library (all worlds), world overview, world settings and the "new article" picker.
import * as store from '../store.js';
import * as sync from '../sync.js';
import * as auth from '../auth.js';
import { TYPES, GROUPS } from '../store.js';
import { templateCounts, codexOf, navShown, NAV_SECTIONS } from '../templates.js';
import { render, plain } from '../markdown.js';
import { exampleWorld } from '../example.js';
import { $, $$, esc, uid, toast, modal, confirmDialog, prepareImage } from '../util.js';
import { templateDialog } from './tpleditor.js';
import { view, state, setTitle, hydrateImages, articleRows, pageHead, icon, flourish } from '../ui.js';
import { todaysPrompt, promptsEnabled } from '../prompts.js';
import { pickerHTML, wirePicker, applyBackground, applyNoise, NOISE_DEFAULT } from '../backgrounds.js';
import { posCSS, wireFocus, applyZoom, zoomOf } from '../focus.js';
import { dropzoneEmpty, wireDropzone } from '../dropzone.js';
import { HANDS, fontFamily, loadFont, cleanFontName } from '../scripts.js';
import { promptCard, wirePromptCard } from './prompts.js';
import { edgeOf, worldEdge, setWorldEdge, edgeSegHTML, edgePreviewHTML } from '../edges.js';

// The world page header's shape (width / height) on this device, recorded
// whenever a world page shows, so world cards and the cover preview crop the
// cover exactly as the header does. Before any is recorded: the page width
// over the header's 240px minimum height.
const HERO_KEY = 'wa.heroRatio';
export function heroRatio() {
  const saved = +localStorage.getItem(HERO_KEY);
  return saved > 0.5 ? saved : Math.min(1400, $('#view')?.clientWidth || innerWidth) / 240;
}
function recordHeroRatio() {
  const hero = $('.world-home .hero-img') || $('.world-home .hero');
  if (hero?.offsetWidth && hero.offsetHeight) try { localStorage.setItem(HERO_KEY, (hero.offsetWidth / hero.offsetHeight).toFixed(3)); } catch { /* private mode */ }
}
addEventListener('resize', () => recordHeroRatio());

const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function viewWorlds() {
  setTitle('');
  const ws = store.worlds();
  const signedOut = sync.getStatus().state === 'off';
  // Opens a .world file: an exported world, or an assistant's import package.
  const openBtn = `<label class="btn" title="An exported world, or an AI assistant’s import with pictures">${icon('upload-simple')} Open .world<input type="file" id="openWorldInput" accept=".world,.zip,.json,application/x-worldatlas-world,application/zip,application/json" hidden></label>`;
  view.innerHTML = `<section class="page">
    ${ws.length ? `
      ${pageHead({ title: 'Your worlds', actions: `${ws.some((w) => store.isDemo(w.id)) ? '' : `<button class="btn quiet" id="openExample">${icon('book-open-text')} Open example</button>`}${openBtn}<button class="btn primary" id="newWorld">${icon('plus')} New world</button>` })}
      <div class="cards">${ws.map((w) => `
        <a class="card world-card" href="#/w/${w.id}">
          <div class="card-cover${zoomOf(w.cardZoom) > 1 ? ' zoomed' : ''}" ${w.image ? `data-bg="${w.image}" style="background-position:${posCSS(w.cardPos || w.imagePos)};--zoom:${zoomOf(w.cardZoom)};--zoom-at:${posCSS(w.cardPos || w.imagePos)}"` : ''}><span>${esc((w.name[0] || '?').toUpperCase())}</span></div>
          <div class="card-body">
            <div class="eyebrow">${store.isDemo(w.id) ? 'Example · ' : ''}${count(store.articlesOf(w.id).length, 'article')} · ${count(store.mapsOf(w.id).length, 'map')}</div>
            <h3>${esc(w.name)}</h3>
            ${w.description ? `<p class="card-desc">${esc(plain(w.description, 150))}</p>` : ''}
          </div>
        </a>`).join('')}</div>` : `
      <div class="empty-state">
        <img class="empty-emblem" src="icons/icon.svg" alt="">
                <h2>Begin a new world</h2>
        <p>Write up its people and places, link them together, and map out its history.</p>
        <div class="actions center">
          <button class="btn primary" id="newWorld">${icon('plus')} Create a world</button>
          ${openBtn}
          <button class="btn" id="example">${icon('book-open-text')} Try an example</button>
        </div>
        ${signedOut ? `<p class="muted small" style="margin-top:1.6rem">Using WorldAtlas on another device? <a href="#/settings">Connect OneDrive</a> to load your worlds.</p>` : ''}
      </div>`}
  </section>`;
  $('#newWorld').onclick = () => worldDialog();
  $('#openWorldInput').onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) (await import('./settings.js')).openWorldFile(f);
  };
  $('#openExample')?.addEventListener('click', async () => {
    location.hash = `#/w/${await exampleWorld(store, { demo: true })}`;
  });
  $('#example')?.addEventListener('click', async () => {
    const id = await exampleWorld(store, { demo: !auth.account() });
    location.hash = `#/w/${id}`;
  });
  hydrateImages();
}

export async function worldDialog(w) {
  const isNew = !w;
  w = w ? { ...w } : { id: uid(), name: '', description: '', image: null };
  await modal(isNew ? 'New world' : 'World settings', `
    <form class="form" id="wf">
      <label>Name<input name="name" required value="${esc(w.name)}" placeholder="e.g. Aerthal"></label>
      <label>Subtitle <small>optional</small><input name="subtitle" value="${esc(w.subtitle || '')}" placeholder="e.g. An atlas of the shattered continent"></label>
      <label>Description<textarea name="description" rows="5">${esc(w.description)}</textarea></label>
      <div class="field-label">Cover image</div>
      <div class="image-field">
        <div class="zoom-frame"><img class="thumb" ${w.image ? `data-img="${w.image}"` : 'hidden'} alt=""></div>
        ${dropzoneEmpty()}
        <label class="btn small">${icon('image')} Choose image<input type="file" accept="image/*" hidden name="file"></label>
        <button type="button" class="btn small quiet" data-rm ${w.image ? '' : 'hidden'}>Remove</button>
        <label class="bg-scale portrait-zoom cover-zoom" ${w.image ? '' : 'hidden'}>Zoom<input type="range" id="coverZoom" min="100" max="300" step="5" value="${Math.round(zoomOf(w.imageZoom) * 100)}"><output>${Math.round(zoomOf(w.imageZoom) * 100)}%</output></label>
        <p class="small muted focus-hint" ${w.image ? '' : 'hidden'}>Drag to frame.</p>
      </div>
      <div class="cover-previews" ${w.image ? '' : 'hidden'}>
        <div style="flex:1"><div class="field-label">On the worlds page
          <button type="button" class="link-btn" data-card-match ${w.cardPos ? '' : 'hidden'}>Same as the header</button></div>
          <div class="card world-card cover-card-prev"><img class="card-cover-img" alt=""><div class="card-cover has-img"></div>
            <div class="card-body"><div class="eyebrow">${isNew ? '0 articles · 0 maps' : `${count(store.articlesOf(w.id).length, 'article')} · ${count(store.mapsOf(w.id).length, 'map')}`}</div><h3 class="card-prev-name">${esc(w.name || 'World name')}</h3></div></div>
          <label class="bg-scale portrait-zoom card-zoom">Zoom<input type="range" id="cardZoom" min="100" max="300" step="5" value="${Math.round(zoomOf(w.cardZoom) * 100)}"><output>${Math.round(zoomOf(w.cardZoom) * 100)}%</output></label></div>
      </div>
      <div class="field-label" style="margin-top:1rem">Background</div>
      ${pickerHTML(w.background, { allowDefault: true })}
      <label class="bg-scale" style="margin-top:.6rem" title="Fine grain over the page that softens flat colours">Noise
        <input type="range" id="noiseRange" min="0" max="100" step="1" value="${w.noise ?? NOISE_DEFAULT}"><output>${w.noise ?? NOISE_DEFAULT}%</output></label>
      <div class="field-label" style="margin-top:1.2rem">Header edge</div>
      <div class="seg" id="edgeSeg">${edgeSegHTML(worldEdge(w))}</div>
      ${edgePreviewHTML(worldEdge(w) || edgeOf(null), esc(w.name || 'World name'))}
      <div class="field-label" style="margin-top:1.2rem">Article infoboxes</div>
      <div class="seg" id="infoboxSeg">${[['', 'Boxed'], ['margin', 'Margin']].map(([k, l]) => `<button type="button" data-ib="${k}" class="${(w.infobox || '') === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="field-label" style="margin-top:1.2rem">Fonts <small>for runes and invented alphabets</small></div>
      <div class="font-list" id="fontList"></div>
      <label class="btn small">${icon('upload-simple')} Add a font<input type="file" id="fontFile" accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2" hidden></label>
      <p class="small muted">Use <code>:::Name</code> … <code>:::</code> or <code>{{Name|text}}</code> in articles. Built in: <code>${Object.keys(HANDS).join('</code>, <code>')}</code>.</p>
      ${isNew ? '' : `<p class="small muted">Months, eras and moons: <a href="#/w/${w.id}/calendar/edit" data-cal>calendar settings</a>.</p>`}
      <div class="actions">
        ${isNew ? '' : `<button type="button" class="btn danger" data-del>${icon('trash')} Delete world</button><button type="button" class="btn quiet" data-export title="The whole world (articles, maps, history and pictures) in one .world file">${icon('download-simple')} Export .world</button><span class="spacer"></span>`}
        <button type="button" class="btn quiet" data-cancel>Cancel</button>
        <button class="btn primary">${isNew ? 'Create world' : 'Save'}</button>
      </div>
    </form>`, {
    onMount: (m, close) => {
      hydrateImages(m);
      const f = $('#wf', m);
      const thumb = $('.thumb', m);
      const hint = $('.focus-hint', m);
      // The world's own fonts, edited here and saved with the world.
      const fonts = structuredClone(w.fonts || []);
      const drawFonts = () => {
        $('#fontList', m).innerHTML = fonts.map((ft, i) => `<div class="font-row">
            <input value="${esc(ft.name)}" data-i="${i}" aria-label="Font name">
            <span class="font-sample" style="font-family:'${fontFamily(ft)}', serif">Aa Bb Cc 123</span>
            <button type="button" class="icon-btn sm" data-rm-font="${i}" aria-label="Remove font">${icon('x')}</button></div>`).join('');
        fonts.forEach(loadFont);
      };
      drawFonts();
      $('#fontList', m).addEventListener('input', (e) => { if (e.target.dataset.i) fonts[+e.target.dataset.i].name = cleanFontName(e.target.value); });
      $('#fontList', m).addEventListener('click', (e) => { const b = e.target.closest('[data-rm-font]'); if (b) { fonts.splice(+b.dataset.rmFont, 1); drawFonts(); } });
      $('#fontFile', m).onchange = async (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) return;
        const ft = { id: uid(), name: cleanFontName(file.name.replace(/\.[^.]+$/, '').replace(/^[0-9a-f]{6,}-/i, '')) || 'Font', file: await store.addImage(new Blob([file], { type: file.type || 'font/ttf' })) };
        if (!(await loadFont(ft))) return toast('That file isn’t a font this browser can read');
        fonts.push(ft);
        drawFonts();
      };
      wireDropzone($('.image-field', m));
      // The cover preview has the shape of this world's page header: measured
      // when that page is open behind the dialog, otherwise as it would be
      // (the wide page's width, min-height 240px in css/app.css).
      const coverRatio = () => {
        const hero = document.querySelector('.world-home .hero-img') || document.querySelector('.world-home .hero');
        if (hero?.offsetWidth && !isNew && state.wid === w.id) return hero.offsetWidth / hero.offsetHeight;
        return heroRatio();
      };
      const focus = wireFocus(thumb, { get: () => w.imagePos, set: (v) => { w.imagePos = v; applyZoom(thumb, v, w.imageZoom); showCover(); }, ratio: coverRatio, zoom: () => w.imageZoom });
      applyZoom(thumb, w.imagePos, w.imageZoom);
      $('#coverZoom', m).addEventListener('input', (e) => {
        const z = +e.target.value / 100;
        w.imageZoom = z > 1 ? z : null;
        e.target.nextElementSibling.textContent = e.target.value + '%';
        applyZoom(thumb, w.imagePos, w.imageZoom);
        showCover();
      });
      $('[data-cancel]', m).onclick = () => close();
      wirePicker(m, w.background, (bg) => { w.background = bg || undefined; if (!bg) delete w.background; }, prepareImage);
      $('[data-cal]', m)?.addEventListener('click', () => close());
      $('[data-export]', m)?.addEventListener('click', async () => (await import('./settings.js')).exportWorldFile(w.id));
      let edge = worldEdge(w);
      // Noise previews live; the world keeps it only when saved.
      let noise = w.noise ?? NOISE_DEFAULT;
      $('#noiseRange', m).addEventListener('input', (e) => { noise = +e.target.value; e.target.nextElementSibling.textContent = noise + '%'; applyNoise(noise); });
      $('#noiseRange', m).addEventListener('dblclick', (e) => { e.target.value = NOISE_DEFAULT; e.target.dispatchEvent(new Event('input')); });
      const prev = $('.edge-preview', m);
      const prevImg = $('.edge-img', prev);
      const cardPrev = $('.cover-card-prev .card-cover', m);
      const cardImg = $('.card-cover-img', m);
      // The card's own focus; until it's dragged it follows the header's.
      const cardFocus = wireFocus(cardImg, {
        get: () => w.cardPos || w.imagePos,
        set: (v) => { w.cardPos = v; $('[data-card-match]', m).hidden = false; applyZoom(cardImg, v, w.cardZoom); },
        ratio: 4 / 5,
        zoom: () => w.cardZoom,
      });
      applyZoom(cardImg, w.cardPos || w.imagePos, w.cardZoom);
      $('#cardZoom', m).addEventListener('input', (e) => {
        const z = +e.target.value / 100;
        w.cardZoom = z > 1 ? z : null;
        e.target.nextElementSibling.textContent = e.target.value + '%';
        applyZoom(cardImg, w.cardPos || w.imagePos, w.cardZoom);
      });
      $('[data-card-match]', m).onclick = (e) => { w.cardPos = null; e.currentTarget.hidden = true; cardFocus.refresh(); };
      // Both previews use the world's own cover when it has one.
      const showCover = async () => {
        $('.cover-previews', m).hidden = !w.image;
        const url = w.image ? await store.imageURL(w.image) : null;
        prevImg.classList.toggle('hero-sample', !url);
        prevImg.style.backgroundImage = url ? `url("${url}")` : '';
        cardPrev.style.backgroundImage = '';
        if (url) cardImg.src = url; else cardImg.removeAttribute('src');
        prevImg.style.backgroundPosition = posCSS(w.imagePos);
        cardFocus?.refresh();
      };
      showCover();
      $('#edgeSeg', m).onclick = (e) => {
        const b = e.target.closest('[data-edge-opt]');
        if (!b) return;
        edge = b.dataset.edgeOpt;
        for (const x of $('#edgeSeg', m).children) x.classList.toggle('on', x === b);
        prev.dataset.edge = edge || edgeOf(null);
      };
      let infobox = w.infobox || '';
      $('#infoboxSeg', m).onclick = (e) => {
        const b = e.target.closest('[data-ib]');
        if (!b) return;
        infobox = b.dataset.ib;
        for (const x of $('#infoboxSeg', m).children) x.classList.toggle('on', x === b);
      };
      f.name.addEventListener('input', () => { $('.edge-title', prev).textContent = $('.card-prev-name', m).textContent = f.name.value || 'World name'; });
      f.file.onchange = async () => {
        const file = f.file.files[0];
        if (!file) return;
        w.image = await store.addImage(await prepareImage(file, 2400));
        w.imagePos = null;
        w.cardPos = null;
        w.imageZoom = null;
        w.cardZoom = null;
        thumb.src = await store.imageURL(w.image); thumb.hidden = false; hint.hidden = false; $('[data-rm]', m).hidden = false; $('.cover-zoom', m).hidden = false;
        $('#coverZoom', m).value = 100; $('#coverZoom', m).nextElementSibling.textContent = '100%'; applyZoom(thumb, null, 1);
        focus.refresh();
        showCover();
      };
      $('[data-rm]', m).onclick = (e) => { w.image = null; w.imagePos = null; w.cardPos = null; w.imageZoom = null; thumb.hidden = true; hint.hidden = true; e.currentTarget.hidden = true; $('.cover-zoom', m).hidden = true; showCover(); };
      $('[data-del]', m)?.addEventListener('click', async () => {
        if (store.isDemo(w.id)) {
          if (!(await confirmDialog('Remove the example world from this device?', 'Remove'))) return;
          await store.removeDemo(w.id);
          close();
          location.hash = '#/';
          return;
        }
        if (!(await confirmDialog(`Delete “${w.name}” and all its articles and maps? This also deletes it on your other devices.`))) return;
        await store.deleteWorld(w.id);
        close();
        location.hash = '#/';
      });
      f.onsubmit = async (e) => {
        e.preventDefault();
        const name = f.name.value.trim();
        if (!name) return toast('Give the world a name');
        // Apply the form to the latest copy, so changes saved meanwhile (prompts, calendar, sync) survive.
        const next = isNew ? w : { ...(store.world(w.id) || w), name, description: f.description.value, image: w.image, imagePos: w.imagePos || null, cardPos: w.cardPos || null, imageZoom: w.imageZoom || null, cardZoom: w.cardZoom || null, background: w.background };
        next.fonts = fonts.filter((ft) => ft.name);
        if (!next.fonts.length) delete next.fonts;
        Object.assign(next, { name, description: f.description.value });
        const subtitle = f.subtitle.value.trim();
        if (subtitle) next.subtitle = subtitle; else delete next.subtitle;
        if (infobox) next.infobox = infobox; else delete next.infobox;
        if (!next.background) delete next.background;
        setWorldEdge(next, edge);
        if (noise === NOISE_DEFAULT) delete next.noise; else next.noise = noise;
        await store.save('worlds', next);
        close();
        if (isNew) location.hash = `#/w/${w.id}`; else state.route();
      };
    },
  });
  // The background picker previews live; put back whatever is now saved.
  applyBackground(state.wid);
}

// Arrange the codex: which templates the sidebar and overview show, and in what order.
export function arrangeCodex(wid) {
  const w = store.world(wid);
  let rows = codexOf(w, store.articlesOf(wid), { all: true }).map(([k, t, n, hidden]) => ({ k, t, n, show: !hidden }));
  const navRows = Object.values(NAV_SECTIONS).map((sec) => `<div class="field-label">${sec.label}</div>
      <div class="arrange-checks">${sec.items.map(([k, label, ic]) => `<label class="check"><input type="checkbox" data-nav="${k}" ${navShown(w, k) ? 'checked' : ''}> ${icon(ic)} ${label}</label>`).join('')}</div>`).join('');
  modal('Arrange the sidebar', `<form id="codexF">
      <p class="muted small" style="margin-top:0">Untick to hide; drag the codex to reorder. Hidden articles stay in search.</p>
      ${navRows}
      <div class="field-label">Codex</div>
      <ul class="codex-list" id="codexList"></ul>
      <div class="actions"><button type="button" class="btn quiet" data-reset>Show everything, usual order</button><span class="spacer"></span>
        <button type="button" class="btn quiet" data-cancel>Cancel</button><button class="btn primary">${icon('check')} Done</button></div></form>`, {
    onMount: (m, close) => {
      const list = $('#codexList', m);
      const draw = () => {
        list.innerHTML = rows.map((r, i) => `<li data-i="${i}" draggable="true" class="${r.show ? '' : 'off'}">
          <span class="handle" title="Drag to reorder">${icon('dots-six-vertical')}</span>
          <label class="check"><input type="checkbox" ${r.show ? 'checked' : ''} data-show="${i}"> ${icon(r.t.icon)} ${esc(r.t.plural)}</label>
          <span class="count muted small">${r.n}</span>
          <button type="button" class="icon-btn sm" data-move="-1" title="Move up" ${i ? '' : 'disabled'}>${icon('caret-up')}</button>
          <button type="button" class="icon-btn sm" data-move="1" title="Move down" ${i < rows.length - 1 ? '' : 'disabled'}>${icon('caret-down')}</button></li>`).join('');
      };
      draw();
      list.addEventListener('change', (e) => { const i = e.target.dataset.show; if (i != null) { rows[+i].show = e.target.checked; draw(); } });
      list.addEventListener('click', (e) => {
        const b = e.target.closest('[data-move]');
        if (!b) return;
        const i = +b.closest('li').dataset.i, j = i + +b.dataset.move;
        [rows[i], rows[j]] = [rows[j], rows[i]];
        draw();
        list.querySelector(`li[data-i="${j}"] [data-move="${b.dataset.move}"]`)?.focus();
      });
      let from = null;
      list.addEventListener('dragstart', (e) => { from = +e.target.closest('li').dataset.i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); });
      list.addEventListener('dragover', (e) => { if (from != null && e.target.closest('li')) e.preventDefault(); });
      list.addEventListener('drop', (e) => {
        const li = e.target.closest('li');
        if (from == null || !li) return;
        e.preventDefault();
        const to = +li.dataset.i;
        const [r] = rows.splice(from, 1);
        rows.splice(to, 0, r);
        from = null;
        draw();
      });
      $('[data-reset]', m).onclick = () => { rows = codexOf({}, store.articlesOf(wid), { all: true }).map(([k, t, n]) => ({ k, t, n, show: true })); m.querySelectorAll('[data-nav]').forEach((c) => { c.checked = true; }); draw(); };
      $('[data-cancel]', m).onclick = () => close();
      $('#codexF', m).onsubmit = async (e) => {
        e.preventDefault();
        const next = { ...store.world(wid) };
        const usual = codexOf({}, store.articlesOf(wid)).map(([k]) => k).join();
        const order = rows.map((r) => r.k);
        const hidden = [...[...m.querySelectorAll('[data-nav]')].filter((c) => !c.checked).map((c) => c.dataset.nav), ...rows.filter((r) => !r.show).map((r) => r.k)];
        // Saved only when it differs from the usual (all shown, usual order).
        if (!hidden.length && order.join() === usual) delete next.codex; else next.codex = { order, hidden };
        await store.save('worlds', next);
        close();
        state.route();
      };
    },
  });
}

export function viewWorld(wid) {
  const w = store.world(wid);
  setTitle(w.name);
  const arts = store.articlesOf(wid);
  const recent = [...arts].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8);
  const cell = (href, ic, label, num) =>
    `<a class="index-cell" href="${href}">${icon(ic)}<span class="label">${label}</span><span class="num">${num}</span></a>`;
  view.innerHTML = `<section class="page wide world-home" data-edge="${edgeOf(wid)}">
    <div class="hero${w.image ? ' with-img' : ''}">
      ${w.image ? `<div class="hero-img edge-img${zoomOf(w.imageZoom) > 1 ? ' zoomed' : ''}" data-bg="${w.image}" style="background-position:${posCSS(w.imagePos)};--zoom:${zoomOf(w.imageZoom)};--zoom-at:${posCSS(w.imagePos)}"></div>` : ''}
      <div class="hero-inner">
        <div class="hero-title"><h1>${esc(w.name)}</h1><div class="title-rule" aria-hidden="true"><span></span></div>${w.subtitle ? `<p class="world-subtitle">${esc(w.subtitle)}</p>` : ''}</div>
        <div class="actions">
          <a class="btn" href="#/w/${w.id}/book" title="Choose articles and maps, and save them as a PDF">${icon('book-open-text')} Export PDF</a>
          <button class="btn" id="editWorld">${icon('gear-six')} World settings</button>
          <button class="btn primary" id="newArt">${icon('plus')} New article</button>
        </div>
      </div>
    </div>
    ${store.isDemo(wid) ? `<div class="demo-banner">${icon('compass')}<div>
      <b>This is an example world.</b> Look around, open the map, try the timeline and family tree, and edit anything you like. It stays on this device and isn’t synced.
      <div class="actions left" style="margin-top:.7rem">
        <button class="btn small primary" id="newOwnWorld">${icon('plus')} Start my own world</button>
        <button class="btn small" id="keepDemo">Keep this as my own</button>
        <button class="btn small quiet" id="removeDemo">Remove example</button>
      </div></div></div>` : ''}
    <div class="world-intro${w.description ? ' two-col' : ''}">
      ${w.description ? `<div class="prose world-desc">${render(w.description, wid)}</div>` : ''}
      <div class="intro-side">
        <div id="todayPrompt" class="today-prompt"></div>
        ${arts.length ? `<button class="btn random-art" id="randomArt">${icon('shuffle')} Read a random article</button>` : ''}
      </div>
    </div>
    ${flourish()}
    <div class="index-grid">
      ${codexOf(w, arts).map(([k, t, n]) => cell(`#/w/${wid}/t/${k}`, t.icon, t.plural, n)).join('')}
      ${navShown(w, 'timeline') ? cell(`#/w/${wid}/timeline`, 'hourglass-medium', 'Timeline', arts.filter((a) => a.start != null).length) : ''}
      ${navShown(w, 'calendar') ? cell(`#/w/${wid}/calendar`, 'calendar-blank', 'Calendar', '') : ''}
      ${navShown(w, 'maps') ? cell(`#/w/${wid}/maps`, 'map-trifold', 'Maps', store.mapsOf(wid).length) : ''}
      ${navShown(w, 'graph') ? cell(`#/w/${wid}/graph`, 'graph', 'Relationships', '') : ''}
    </div>
    <div class="section-head"><h2>Recently written</h2><a class="small" href="#/w/${wid}/t/all">All articles →</a></div>
    ${recent.length ? articleRows(recent, wid) : `<div class="empty-state small"><p>No articles yet. <a href="#" id="newArt2">Write the first one</a>.</p></div>`}
  </section>`;
  const showPrompt = (p, eyebrow = 'Today’s prompt') => {
    $('#todayPrompt').innerHTML = promptCard(wid, p, { eyebrow }) + `<a class="small more-prompts" href="#/w/${wid}/prompts">All writing prompts →</a>`;
    wirePromptCard(wid, $('#todayPrompt'), { onChange: (np) => showPrompt(np, 'Another prompt') });
  };
  if (promptsEnabled()) showPrompt(todaysPrompt(wid));
  $('#editWorld').onclick = () => worldDialog(store.world(wid));
  // A different article each time; never the one just shown.
  $('#randomArt')?.addEventListener('click', () => {
    const pool = arts.length > 1 ? arts.filter((a) => a.id !== state.lastRandom) : arts;
    const a = pool[Math.floor(Math.random() * pool.length)];
    state.lastRandom = a.id;
    location.hash = `#/w/${wid}/a/${a.id}`;
  });
  $('#newOwnWorld')?.addEventListener('click', () => worldDialog());
  $('#keepDemo')?.addEventListener('click', async () => {
    if (!(await confirmDialog(`Keep ${w.name} as a normal world? It will sync to OneDrive like your other worlds.`, 'Keep it', { title: 'Keep the example', danger: false }))) return;
    await store.keepDemo(wid);
    state.route();
  });
  $('#removeDemo')?.addEventListener('click', async () => {
    if (!(await confirmDialog('Remove the example world from this device? You can bring it back from the start screen.', 'Remove'))) return;
    await store.removeDemo(wid);
    location.hash = '#/';
  });
  $('#newArt').onclick = () => newArticleDialog(wid);
  $('#newArt2')?.addEventListener('click', (e) => { e.preventDefault(); newArticleDialog(wid); });
  // The contents grid: as many columns as fit, then evened out so the last row
  // isn't left short (21 entries in 8 columns becomes 3 rows of 7).
  const grid = $('.index-grid');
  const balance = () => {
    const n = grid.children.length;
    if (!n || !grid.clientWidth) return;
    const rows = Math.ceil(n / Math.max(1, Math.floor(grid.clientWidth / 165)));
    grid.style.gridTemplateColumns = `repeat(${Math.ceil(n / rows)}, minmax(0, 1fr))`;
  };
  balance();
  const ro = new ResizeObserver(balance);
  ro.observe(grid);
  const prev = state.cleanup;
  state.cleanup = () => { prev?.(); ro.disconnect(); };
  recordHeroRatio();
  hydrateImages();
}

// Template picker. `extra` is a query string added to the new-article link
// (e.g. "?parent=…"); `title` pre-fills the new article's title.
export function newArticleDialog(wid, extra = '', { title } = {}) {
  wid ||= localStorage.getItem('wa.lastWorld');
  if (!store.world(wid)) wid = store.worlds()[0]?.id;
  if (!wid) return worldDialog();
  if (title) extra += (extra ? '&' : '?') + 'title=' + encodeURIComponent(title);
  // Templates are made and changed from here too: New template, or a template's pencil.
  const editTemplate = async (type, close) => {
    close();
    const id = await templateDialog(wid, type);
    if (state.wid === wid) state.route({ keepScroll: true }); // the sidebar and page follow the change
    if (id && !type) location.hash = `#/w/${wid}/new/${id}${extra}`; // a new template: start its first article
    else newArticleDialog(wid, extra.replace(/[?&]title=[^&]*/, '').replace(/^&/, '?'), { title });
  };
  modal(title ? `Create “${title}”` : 'New article', `<div class="tpl-head"><p class="muted">${title ? 'Pick a template to start from.' : 'Pick a template. You can change it later.'}</p>
      <button type="button" class="btn small" data-new-tpl>${icon('plus')} New template</button></div>
    ${Object.entries(GROUPS).map(([g, gl]) => {
      const items = Object.entries(TYPES).filter(([, t]) => t.group === g);
      const tiles = items.map(([k, t]) =>
        `<a class="type-choice" href="#/w/${wid}/new/${k}${extra}" data-go title="${esc(t.hint)}">${icon(t.icon)}<span><b>${esc(t.label)}${t.custom ? '<span class="tag-custom">Custom</span>' : ''}</b><small>${esc(t.hint)}</small></span>
          <button type="button" class="tpl-pencil" data-edit-tpl="${k}" title="Edit template" aria-label="Edit the ${esc(t.label)} template">${icon('pencil-simple')}</button></a>`).join('')
        + (g === 'other' ? `<button type="button" class="type-choice new-tpl" data-new-tpl>${icon('plus-circle')}<span><b>New template</b><small>Your own: a name, icon, category, infobox fields and outline.</small></span></button>` : '');
      return tiles ? `<div class="type-group">${esc(gl)}</div><div class="type-grid">${tiles}</div>` : '';
    }).join('')}`,
  {
    onMount: (m, close) => {
      $$('[data-go]', m).forEach((a) => a.addEventListener('click', (e) => { if (!e.target.closest('[data-edit-tpl]')) close(); }));
      $$('[data-edit-tpl]', m).forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); editTemplate(b.dataset.editTpl, close); }));
      $$('[data-new-tpl]', m).forEach((b) => b.addEventListener('click', () => editTemplate(null, close)));
    },
  });
}
