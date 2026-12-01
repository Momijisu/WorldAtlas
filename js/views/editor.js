// Article editor: content, infobox fields, calendar dates, relationships.
import * as store from '../store.js';
import { TYPES, GROUPS } from '../store.js';
import { outlineOf, outlineHeadings } from '../templates.js';
import { render, headingsOf, CALLOUTS } from '../markdown.js';
import { calendarOf, formatDate } from '../calendar.js';
import { REL_TYPES, REL_GROUPS, relTarget, relationsOf, fieldsWithRelations, relKey } from '../relations.js';
import { resolvePrompt, recordAnswer } from '../prompts.js';
import { guidanceFor, guidanceEnabled, headingsIn } from '../guidance.js';
import { $, $$, esc, uid, toast, modal, confirmDialog, prepareImage } from '../util.js';
import { wireFocus, BANNER_POS, applyZoom, zoomOf } from '../focus.js';
import { dropzoneEmpty, wireDropzone } from '../dropzone.js';
import { scriptsFor, familyFor, HANDS } from '../scripts.js';
import { pickerHTML, wirePickers } from '../picker.js';
import { similarTo } from '../duplicates.js';
import { view, state, setTitle, hydrateImages, icon, typeIcon, pageHead, worldCrumb, sep } from '../ui.js';
import { tableCommand } from '../tables.js';
import { statblockCommand } from '../statblocks.js';

export function viewEditor(wid, a, isNew, { prompt: promptKey, version: startVersion } = {}) {
  const prompt = promptKey ? resolvePrompt(wid, promptKey) : null;
  const w = store.world(wid);
  const cal = calendarOf(w);
  const oldTitle = a.title;
  a.fields ||= {};
  a.tags ||= [];
  a.relations ||= [];
  // Versions (see the Versions section below): the list, and each one's content while editing.
  const vlist = (a.versions?.length > 1 ? a.versions : []).map((v) => ({ ...v }));
  const drafts = new Map();
  const mainV = () => vlist.find((v) => v.main) || vlist[0];
  const picOf = (o, k) => ({ id: o[k] ?? null, pos: o[k + 'Pos'] ?? null, zoom: o[k + 'Zoom'] ?? null });
  const samePic = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  for (const v of vlist) {
    drafts.set(v.id, v.main
      ? { summary: a.summary || '', body: a.body || '', fields: { ...a.fields }, pics: { image: picOf(a, 'image'), banner: picOf(a, 'banner') } }
      : { summary: v.summary || '', body: v.body ?? '', fields: { ...(v.fields || {}) }, pics: { image: Object.hasOwn(v, 'image') ? picOf(v, 'image') : undefined, banner: Object.hasOwn(v, 'banner') ? picOf(v, 'banner') : undefined } });
  }
  if (vlist.length && !vlist.some((v) => v.main)) vlist[0].main = true;
  let curV = vlist.length ? mainV().id : null;
  // What this edit is based on, to spot changes synced in while editing.
  const baseAt = a.updatedAt;
  const baseContent = JSON.stringify(store.contentOf(a));
  let dirty = isNew && !!a.title;
  state.guard = () => dirty;
  state.guardMessage = 'Discard your unsaved changes to this article?';
  setTitle(isNew ? 'New article' : 'Editing ' + a.title);
  const excluded = isNew ? new Set() : new Set([a.id, ...store.descendantIds(a)]);
  const cancelHref = isNew ? (a.parentId ? `#/w/${wid}/a/${a.parentId}` : `#/w/${wid}`) : `#/w/${wid}/a/${a.id}`;
  // A month past the end of the calendar (e.g. after months were removed) is kept as is.
  const monthOpts = (sel) => `<option value="">Month</option>` +
    cal.months.map((m, i) => `<option value="${i}" ${sel === i ? 'selected' : ''}>${esc(m.name)}</option>`).join('') +
    (sel != null && sel >= cal.months.length ? `<option value="${sel}" selected>Month ${sel + 1}</option>` : '');
  const dateRow = (prefix, y, m, d) => `<div class="date-row">
      <input name="${prefix}" type="number" step="1" value="${y ?? ''}" placeholder="Year" aria-label="Year">
      <select name="${prefix}M" aria-label="Month">${monthOpts(m)}</select>
      <input name="${prefix}D" type="number" min="1" step="1" value="${d ?? ''}" placeholder="Day" aria-label="Day">
    </div>`;

  view.innerHTML = `<form class="page editor" id="ed" autocomplete="off">
    ${pageHead({
      sticky: true,
      eyebrow: `${worldCrumb(wid)} ${sep} ${isNew ? 'New' : 'Editing'} ${esc((TYPES[a.type] || TYPES.article).label.toLowerCase())}`,
      title: esc(a.title || 'Untitled'),
      actions: `${isNew ? '' : `<button type="button" class="btn danger" id="del">${icon('trash')}<span class="hide-sm">Delete</span></button>`}
        <a class="btn quiet" href="${cancelHref}">Cancel</a>
        <button class="btn primary">${icon('check')} Save</button>`,
    })}
    ${a.conflict ? `<div class="conflict-banner">${icon('warning')}<div><b>Conflicting edits.</b> Saving here won’t clear the conflict. <a href="#/w/${wid}/a/${a.id}/resolve">Resolve it</a>.</div></div>` : ''}
    ${prompt ? `<div class="prompt-callout">${icon('feather')}<div><div class="eyebrow">Writing prompt</div><p>${esc(prompt.text)}</p></div></div>` : ''}
    <div class="editor-grid">
      <div class="editor-main">
        <label>Title<input name="title" required value="${esc(a.title)}" placeholder="e.g. Queen Ysolde"></label>
        <p class="similar-note" id="similarNote" hidden></p>
        <label>Also known as<input name="aliases" value="${esc((a.aliases || []).join(', '))}" placeholder="e.g. The Iron Queen, Ysolde Ardent"></label>
        <div class="row">
          <label>Template<select name="type">${Object.entries(GROUPS).map(([g, gl]) => `<optgroup label="${esc(gl)}">${Object.entries(TYPES).filter(([, t]) => t.group === g).map(([k, t]) => `<option value="${k}" ${k === a.type ? 'selected' : ''}>${t.label}</option>`).join('')}</optgroup>`).join('')}</select></label>
          <label>Part of${pickerHTML({ name: 'parentId', value: a.parentId || '', placeholder: 'None · type to find one', label: 'Part of' })}</label>
        </div>
        <p class="tpl-hint" id="tplHint"></p>
        <div class="ver-edit" id="verBar"></div>
        <label>Summary<textarea name="summary" rows="2" class="ac-target">${esc(a.summary)}</textarea></label>
        ${guidanceEnabled() ? '<details class="guide" id="guide"><summary></summary><div class="guide-outline"></div><ol class="guide-list"></ol></details>' : ''}
        <div class="field-label">Content <small>type <code>[[</code> to link</small></div>
        <div class="md-toolbar">
          <button type="button" data-md="bold" title="Bold">${icon('text-b')}</button>
          <button type="button" data-md="italic" title="Italic">${icon('text-italic')}</button>
          <button type="button" data-md="h2" title="Heading">${icon('text-h-two')}</button>
          <button type="button" data-md="h3" title="Subheading">${icon('text-h-three')}</button>
          <button type="button" data-md="ul" title="Bullet list">${icon('list-bullets')}</button>
          <button type="button" data-md="quote" title="Quote">${icon('quotes')}</button>
          <button type="button" data-md="link" title="Link to article">${icon('link-simple')}</button>
          <button type="button" data-md="hr" title="Divider">${icon('minus')}</button>
          <button type="button" id="tableBtn" title="Table: add one, or edit the table the cursor is in">${icon('table')}<span class="hide-sm">Table</span></button>
          <button type="button" id="statblockBtn" title="Statblock: add one, or edit the statblock the cursor is in">${icon('scroll')}<span class="hide-sm">Statblock</span></button>
          <span class="md-script"><button type="button" id="calloutBtn" title="Callout: a note, tip or warning box" aria-haspopup="true">${icon('info')}<span class="hide-sm">Callout</span></button>
            <span class="script-menu" id="calloutMenu" hidden>${Object.entries(CALLOUTS).map(([k, c]) => `<button type="button" data-callout="${k}" class="callout-pick callout-${k}">${icon(c.icon)}<span>${c.label}</span></button>`).join('')}</span></span>
          <span class="md-script"><button type="button" id="scriptBtn" title="Handwriting or a world font" aria-haspopup="true">${icon('feather')}<span class="hide-sm">Script</span></button>
            <span class="script-menu" id="scriptMenu" hidden></span></span>
          <span class="spacer"></span>
          <span class="seg md-mode" role="group" aria-label="Editing view">
            <button type="button" data-mode="live" title="See formatting as you type">Live</button>
            <button type="button" data-mode="markdown" title="Plain Markdown">Markdown</button>
            <button type="button" data-mode="preview" title="Read-only preview">${icon('eye')}<span class="hide-sm">Preview</span></button>
          </span>
        </div>
        <textarea name="body" rows="18" class="md ac-target" placeholder="**bold**, *italic*, ## heading, - list, [[Article link]]">${esc(a.body)}</textarea>
        <div class="live-editor" id="liveBody" hidden></div>
        <div class="prose md-preview" hidden></div>
        <details class="secret-edit" ${a.gmNotes ? 'open' : ''}><summary>${icon('lock-simple')} Secrets &amp; GM notes</summary>
          <textarea name="gmNotes" rows="5" class="ac-target" placeholder="Collapsed on the article page">${esc(a.gmNotes)}</textarea></details>
      </div>
      <aside class="editor-side">
        <div class="panel">
          <div class="field-label">Portrait / image</div>
          <div class="image-field">
            <div class="zoom-frame"><img class="thumb" ${a.image ? `data-img="${a.image}"` : 'hidden'} alt=""></div>
            ${dropzoneEmpty('a portrait')}
            <label class="btn small">${icon('image')} Choose image<input type="file" accept="image/*" hidden id="imgFile"></label>
            <button type="button" class="btn small quiet" id="imgRm" ${a.image ? '' : 'hidden'}>Remove</button>
            <button type="button" class="btn small quiet" id="portraitFromBanner" hidden>${icon('image')} Use header image</button>
            <label class="bg-scale portrait-zoom" id="imgZoomRow" ${a.image ? '' : 'hidden'}>Zoom<input type="range" id="imgZoom" min="100" max="300" step="5" value="${Math.round(zoomOf(a.imageZoom) * 100)}"><output>${Math.round(zoomOf(a.imageZoom) * 100)}%</output></label>
            <p class="small muted focus-hint" id="imgHint" ${a.image ? '' : 'hidden'}>Drag to frame.</p>
          </div>
        </div>
        <div class="panel">
          <div class="field-label">Header image</div>
          <div class="image-field">
            <div class="zoom-frame"><img class="thumb banner-thumb" ${a.banner ? `data-img="${a.banner}"` : 'hidden'} alt=""></div>
            ${dropzoneEmpty('a header image')}
            <label class="btn small">${icon('image')} Choose image<input type="file" accept="image/*" hidden id="bannerFile"></label>
            <button type="button" class="btn small quiet" id="bannerRm" ${a.banner ? '' : 'hidden'}>Remove</button>
            <button type="button" class="btn small quiet" id="bannerFromPortrait" hidden>${icon('image')} Use portrait</button>
            <label class="bg-scale portrait-zoom" id="bannerZoomRow" ${a.banner ? '' : 'hidden'}>Zoom<input type="range" id="bannerZoom" min="100" max="300" step="5" value="${Math.round(zoomOf(a.bannerZoom) * 100)}"><output>${Math.round(zoomOf(a.bannerZoom) * 100)}%</output></label>
            <p class="small muted focus-hint" id="bannerHint" ${a.banner ? '' : 'hidden'}>Drag to frame.</p>
          </div>
        </div>
        ${store.mapsOf(wid).length ? `<div class="panel">
          <label class="field-label" for="mapPick">Map</label>
          <select id="mapPick" name="mapId"><option value="">None</option>${store.mapsOf(wid).sort((x, y) => x.name.localeCompare(y.name))
            .map((m) => `<option value="${m.id}" ${a.mapId === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>
        </div>` : ''}
        <div class="panel">
          <div class="field-label">Date</div>
          <div class="muted small" style="margin-bottom:.3rem">Date / start</div>
          ${dateRow('start', a.start, a.startM, a.startD)}
          <div class="muted small" style="margin:.6rem 0 .3rem">End <small>(optional)</small></div>
          ${dateRow('end', a.end, a.endM, a.endD)}
          <div class="date-preview" id="datePreview"></div>
          <label>Date text <small>shown instead</small><input name="dateLabel" value="${esc(a.dateLabel)}" placeholder="e.g. The Long Winter"></label>
          <a class="small" href="#/w/${wid}/calendar/edit">${icon('calendar-blank')} Calendar settings</a>
        </div>
        <div class="panel">
          <div class="field-label">Relationships</div>
          <div id="rels"></div>
          <button type="button" class="btn small" id="addRel">${icon('plus')} Add relationship</button>
        </div>
        <div class="panel">
          <div class="field-label">Infobox</div>
          <div id="fields"></div>
          <button type="button" class="btn small" id="addField">${icon('plus')} Add field</button>
        </div>
        <div class="panel">
          <label>Tags<input name="tags" value="${esc(a.tags.join(', '))}" placeholder="noble, ancient, war"></label>
        </div>
      </aside>
    </div>
  </form>`;

  const f = $('#ed');
  hydrateImages();
  const markDirty = () => { dirty = true; };
  f.addEventListener('input', markDirty);
  f.addEventListener('change', markDirty);
  f.title.addEventListener('input', () => { $('.page-head h1', f).textContent = f.title.value || 'Untitled'; });
  // A heads-up when the title looks like an article that already exists.
  const similarNote = () => {
    const near = similarTo(wid, f.title.value, a.id).filter((x) => x.title.toLowerCase() !== f.title.value.trim().toLowerCase()).slice(0, 3);
    $('#similarNote').hidden = !near.length;
    $('#similarNote').innerHTML = near.length ? `${icon('warning')} Similar to ${near.map((x) => `<a href="#/w/${wid}/a/${x.id}" target="_blank">${esc(x.title)}</a> <small>${esc(TYPES[x.type]?.label || '')}</small>`).join(', ')}. Same thing?` : '';
  };
  f.title.addEventListener('input', similarNote);
  if (isNew) similarNote();

  // Dates
  const readDate = (p) => {
    const y = f[p].value.trim();
    if (y === '' || isNaN(+y)) return null;
    const m = f[p + 'M'].value === '' ? null : +f[p + 'M'].value;
    const dRaw = f[p + 'D'].value.trim();
    const d = m == null || dRaw === '' || isNaN(+dRaw) ? null : Math.max(1, Math.min(Math.round(+dRaw), cal.months[m]?.days ?? Infinity));
    return { y: Math.round(+y), m, d };
  };
  const preview = () => {
    const s = readDate('start'), e = readDate('end');
    $('#datePreview').textContent = f.dateLabel.value.trim() || (s ? formatDate(cal, s) + (e ? ' – ' + formatDate(cal, e) : '') : '');
  };
  ['start', 'startM', 'startD', 'end', 'endM', 'endD', 'dateLabel'].forEach((n) => f[n].addEventListener('input', preview));
  ['startM', 'endM'].forEach((n) => f[n].addEventListener('change', preview));
  preview();

  // Relationships
  const relsEl = $('#rels');
  const REL_NEW_TYPE = { member: 'organization', leader: 'organization', serves: 'organization', rules: 'location', locatedIn: 'location', locationOf: 'building',
    worships: 'religion', owns: 'item', created: 'item', hasMember: 'character', ledBy: 'character', deputy: 'organization', hasDeputy: 'character', ruledBy: 'character', servedBy: 'character' };
  const relTypeOptions = (sel) => Object.entries(REL_GROUPS).map(([g, gl]) =>
    `<optgroup label="${gl}">${Object.entries(REL_TYPES).filter(([, t]) => t.group === g)
      .map(([k, t]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${t.label}</option>`).join('')}</optgroup>`).join('');
  // from: the article a relationship is stored on, when it was added there.
  const addRel = (r = { id: uid(), type: 'ally', target: '', note: '' }, from = null) => {
    const row = document.createElement('div');
    row.className = 'rel-row';
    row.dataset.id = r.id;
    if (from) row.dataset.from = from;
    row.innerHTML = `<div class="top"><button type="button" class="grip" data-grip aria-label="Move this relationship" title="Drag to reorder, or use the arrow keys">${icon('dots-six-vertical')}</button><select class="rt" aria-label="Relationship">${relTypeOptions(r.type)}</select>
        <button type="button" class="icon-btn" title="Remove">${icon('x')}</button></div>
      ${pickerHTML({ cls: 'rtarget', value: relTarget(wid, r)?.id || r.target || '', nameCls: 'rname', named: r.name || '', placeholder: 'Type a name or find an article', label: 'Related article' })}
      <input class="rnote" placeholder="Note (optional)" value="${esc(r.note || '')}">
      ${from ? `<small class="muted rel-from">Added on ${esc(store.article(from)?.title || 'another article')}</small>` : ''}`;
    row.querySelector('.top .icon-btn').onclick = () => { row.remove(); dirty = true; };
    relsEl.appendChild(row);
    // A new article made from here starts as the template the relationship suggests.
    wirePickers(row, wid, { exclude: new Set([a.id]), createType: () => REL_NEW_TYPE[row.querySelector('.rt').value] || 'character' });
    return row;
  };
  a.relations.forEach((r) => addRel(r));
  // Relationships added on other articles that point here, shown from this
  // side. Changing or removing one here updates the article it's stored on.
  const own = new Set(a.relations.map((r) => r.type + (relTarget(wid, r)?.id || r.target)));
  const incoming = isNew ? [] : store.articlesOf(wid).filter((o) => o.id !== a.id)
    .flatMap((o) => (o.relations || []).filter((r) => REL_TYPES[r.type] && relTarget(wid, r)?.id === a.id).map((rel) => ({ from: o.id, rel })))
    .filter(({ from, rel }) => !own.has(REL_TYPES[rel.type].inverse + from));
  incoming.forEach(({ from, rel }) => addRel({ id: rel.id, type: REL_TYPES[rel.type].inverse, target: from, note: rel.note }, from));
  // The order they're listed in, as the article shows them (and its family tree
  // or organisation chart): set by dragging the grips, or the arrow keys on one.
  const rowKey = (row) => {
    const target = row.querySelector('.rtarget').value, name = row.querySelector('.rname')?.value.trim();
    return relKey(row.querySelector('.rt').value, target ? { id: target } : null, name);
  };
  let reordered = false;
  if (a.relOrder?.length) {
    const at = new Map(a.relOrder.map((k, i) => [k, i]));
    [...relsEl.children].map((row, i) => ({ row, p: at.get(rowKey(row)) ?? Infinity, i }))
      .sort((x, y) => x.p - y.p || x.i - y.i).forEach(({ row }) => relsEl.appendChild(row));
  }
  const moved = () => { reordered = true; dirty = true; };
  relsEl.addEventListener('keydown', (e) => {
    const grip = e.target.closest('[data-grip]');
    if (!grip || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const row = grip.closest('.rel-row');
    const sib = e.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling;
    if (!sib) return;
    if (e.key === 'ArrowUp') relsEl.insertBefore(row, sib); else relsEl.insertBefore(sib, row);
    grip.focus();
    moved();
  });
  relsEl.addEventListener('pointerdown', (e) => {
    const grip = e.target.closest('[data-grip]');
    if (!grip || e.button !== 0) return;
    e.preventDefault();
    const row = grip.closest('.rel-row');
    row.classList.add('dragging');
    // Listened for on the page: moving the row would drop a pointer capture.
    const move = (ev) => {
      const over = [...relsEl.children].find((r) => r !== row && ev.clientY < r.getBoundingClientRect().top + r.offsetHeight / 2);
      if (over !== row.nextElementSibling) { relsEl.insertBefore(row, over || null); moved(); }
    };
    const up = () => {
      row.classList.remove('dragging');
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', up);
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
  });
  $('#addRel').onclick = () => addRel().querySelector('.apick-q').focus();
  wirePickers($('#ed'), wid, { exclude: excluded });

  // Infobox fields, grouped by the template's sections; extra fields go under "Other".
  const fieldsEl = $('#fields');
  const fromRelHint = (txt) => esc('From relationships: ' + txt.replace(/\[\[|\]\]/g, ''));
  const sameHint = (same, k) => esc(`Same as ${same.name}: ${String(same.fields[k]).replace(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, (_, t, l) => l || t)}`);
  const customRow = (k = '', v = '', auto = '', same = '') => `<div class="kv"><input class="k" placeholder="Field" value="${esc(k)}"><input class="v" placeholder="${same || (auto ? fromRelHint(auto) : 'Value, or [[Article]]')}" value="${esc(v)}"><button type="button" class="icon-btn" title="Remove" data-rm>${icon('x')}</button></div>`;
  const readFields = () => $$('.kv', fieldsEl).map((row) => [row.querySelector('.k').value.trim(), row.querySelector('.v').value]).filter(([k]) => k);
  // Empty fields that a saved relationship fills (an organization's Leader) say so.
  const savedRels = a.id && store.article(a.id) ? relationsOf(store.article(a.id), { named: true }) : [];
  // same: on a version other than the main one, { name, fields } of the main
  // version: empty fields show its value, which is what they'll show.
  function drawFields(values, type, same = sameNow()) {
    const t = TYPES[type] || TYPES.article;
    if (same) for (const k of Object.keys(same.fields)) if (!t.fields.includes(k) && !values.some(([x]) => x === k)) values = [...values, [k, '']];
    const map = new Map(values);
    const auto = fieldsWithRelations([...t.fields, ...values.map(([k]) => k)], {}, savedRels, t.fill).fields;
    const inTemplate = new Set(t.fields);
    let html = '';
    for (const sec of t.sections) {
      html += `<div class="kv-sec">${esc(sec.name)}</div>`;
      for (const k of sec.fields) {
        html += `<div class="kv tpl"><input class="k" type="hidden" value="${esc(k)}"><label class="k-lab" for="fv-${esc(k)}">${esc(k)}</label><input class="v" id="fv-${esc(k)}" value="${esc(map.get(k) ?? '')}"${same && String(same.fields[k] ?? '').trim() ? ` placeholder="${sameHint(same, k)}"` : auto[k] ? ` placeholder="${fromRelHint(auto[k])}"` : ''}></div>`;
      }
    }
    const extra = values.filter(([k]) => !inTemplate.has(k));
    html += `<div class="kv-sec" id="otherSec" ${extra.length || !t.sections.length ? '' : 'hidden'}>${t.sections.length ? 'Other' : 'Fields'}</div>`;
    html += extra.map(([k, v]) => customRow(k, v, auto[k], same && String(same.fields[k] ?? '').trim() ? sameHint(same, k) : '')).join('');
    fieldsEl.innerHTML = html;
    // Values can link to articles: typing [[ suggests titles, as in the text.
    $$('.kv .v', fieldsEl).forEach((input) => attachAutocomplete(input, wid));
  }
  fieldsEl.addEventListener('click', (e) => {
    const rm = e.target.closest('[data-rm]');
    if (rm) { rm.closest('.kv').remove(); dirty = true; }
  });
  drawFields(Object.entries(a.fields), a.type);
  $('#addField').onclick = () => {
    $('#otherSec').hidden = false;
    fieldsEl.insertAdjacentHTML('beforeend', customRow());
    attachAutocomplete($$('.kv .v', fieldsEl).at(-1), wid);
    $$('.kv .k', fieldsEl).at(-1).focus();
  };
  const tplHint = () => { $('#tplHint').textContent = TYPES[f.type.value]?.hint || ''; };
  tplHint();
  let shownType = f.type.value;
  f.type.onchange = () => {
    // A new article still showing its template's outline (or nothing) takes the new one's.
    const before = f.body.value.trim();
    if (isNew && (!before || before === outlineOf(shownType).trim())) setBody(outlineOf(f.type.value));
    shownType = f.type.value;
    const next = new Set(TYPES[f.type.value].fields);
    // Keep anything filled in, plus fields of the new template; drop empty leftovers.
    drawFields(readFields().filter(([k, v]) => v.trim() || next.has(k)), f.type.value);
    tplHint();
    drawGuide();
  };

  // Replace the article text from code (an outline), in whichever view is showing.
  function setBody(text) {
    f.body.value = text;
    f.body.dispatchEvent(new Event('input', { bubbles: true }));
    if (mode === 'live') live.setValue(text, text.length, text.length);
    dirty = true;
  }
  // Writing guide: questions for this template; choosing one adds its heading to the article.
  const guide = $('#guide');
  function drawGuide() {
    if (!guide) return;
    const items = guidanceFor(f.type.value);
    const have = headingsIn(f.body.value);
    const done = items.filter((g) => have.has(g.h.toLowerCase())).length;
    const missing = outlineHeadings(outlineOf(f.type.value)).filter((o) => !have.has(o.text.toLowerCase()));
    guide.dataset.outline = missing.length;
    $('.guide-outline', guide).innerHTML = missing.length ? `<button type="button" class="btn small" data-outline>${icon('text-h-two')} Add the ${esc((TYPES[f.type.value]?.label || 'Article').toLowerCase())} outline <span class="muted">· ${missing.length} heading${missing.length === 1 ? '' : 's'}</span></button>` : '';
    $('summary', guide).innerHTML = `${icon('compass')} Writing guide <span class="muted">· ${esc(TYPES[f.type.value]?.label || 'Article')} · ${done} of ${items.length} covered</span>`;
    $('.guide-list', guide).innerHTML = items.map((g, i) => `
      <li class="${have.has(g.h.toLowerCase()) ? 'done' : ''}"><button type="button" data-g="${i}">
        <span class="g-mark">${have.has(g.h.toLowerCase()) ? icon('check') : icon('plus')}</span>
        <span><b>${esc(g.h)}</b><span class="g-q">${esc(g.q)}</span></span>
      </button></li>`).join('');
  }
  if (guide) {
    try { guide.open = localStorage.getItem('wa.guideOpen') !== '0' && (isNew || !a.body); } catch { guide.open = isNew; }
    guide.addEventListener('toggle', () => { try { localStorage.setItem('wa.guideOpen', guide.open ? '1' : '0'); } catch { /* ignore */ } });
    // The template's outline, for an article written before it had one: the
    // headings it doesn't have yet go at the end (prompts are never saved).
    $('.guide-outline', guide).onclick = async (e) => {
      if (!e.target.closest('[data-outline]')) return;
      if (mode === 'preview') await setMode(lastEditMode);
      const have = headingsIn(f.body.value);
      const lines = String(outlineOf(f.type.value)).split('\n');
      const keep = [];
      let skip = false;
      for (const line of lines) {
        const h = line.match(/^#{1,6}\s+(.+?)\s*#*\s*$/);
        if (h) skip = have.has(h[1].toLowerCase());
        if (!skip) keep.push(line);
      }
      const add = keep.join('\n').trim();
      if (!add) return;
      const cur = f.body.value.replace(/\s+$/, '');
      setBody(cur ? `${cur}\n\n${add}\n` : `${add}\n`);
    };
    $('.guide-list', guide).onclick = async (e) => {
      const b = e.target.closest('[data-g]');
      if (!b) return;
      const g = guidanceFor(f.type.value)[+b.dataset.g];
      const body = f.body;
      if (mode === 'preview') await setMode(lastEditMode);
      const re = new RegExp('^#{1,4}\\s+' + g.h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'im');
      const m = body.value.match(re);
      let pos;
      if (m) pos = m.index + m[0].length;
      else {
        const sepr = body.value.trim() ? (body.value.endsWith('\n\n') ? '' : body.value.endsWith('\n') ? '\n' : '\n\n') : '';
        body.value += `${sepr}## ${g.h}\n`;
        pos = body.value.length;
        body.dispatchEvent(new Event('input', { bubbles: true }));
      }
      body.focus();
      body.setSelectionRange(pos, pos);
      if (mode === 'live') { live.setValue(body.value, pos, pos); live.focus(); return; }
      const lineH = parseFloat(getComputedStyle(body).lineHeight) || 26;
      body.scrollTop = Math.max(0, body.value.slice(0, pos).split('\n').length * lineH - body.clientHeight / 2);
    };
    f.body.addEventListener('input', drawGuide);
    drawGuide();
  }

  // Image
  const thumb = $('.image-field .thumb:not(.banner-thumb)', f);
  const iFocus = wireFocus(thumb, { get: () => a.imagePos, set: (v) => { a.imagePos = v; dirty = true; applyZoom(thumb, v, a.imageZoom); }, ratio: 1, zoom: () => a.imageZoom });
  applyZoom(thumb, a.imagePos, a.imageZoom);
  $('#imgZoom').addEventListener('input', (e) => {
    const z = +e.target.value / 100;
    a.imageZoom = z > 1 ? z : null;
    dirty = true;
    e.target.nextElementSibling.textContent = e.target.value + '%';
    applyZoom(thumb, a.imagePos, a.imageZoom);
  });
  const bThumb = $('.banner-thumb', f);
  $$('.image-field', f).forEach((z) => wireDropzone(z));
  // The header image's preview has the shape the article's header has on this
  // screen: as wide as the page, clamp(220px, 38vw, 420px) tall (css/features.css).
  // The header's shape on the article page: as wide as the whole content area
  // (full width, see css/features.css), as tall as clamp(240px, 40vw, 520px).
  const heroRatio = () => ($('#view')?.clientWidth || f.clientWidth || 1000) / Math.min(520, Math.max(240, innerWidth * 0.40));
  const bFocus = wireFocus(bThumb, { get: () => a.bannerPos, set: (v) => { a.bannerPos = v; dirty = true; applyZoom(bThumb, v, a.bannerZoom); }, ratio: heroRatio, fallback: BANNER_POS, zoom: () => a.bannerZoom });
  applyZoom(bThumb, a.bannerPos || BANNER_POS, a.bannerZoom);
  $('#bannerZoom').addEventListener('input', (e) => {
    const z = +e.target.value / 100;
    a.bannerZoom = z > 1 ? z : null;
    dirty = true;
    e.target.nextElementSibling.textContent = e.target.value + '%';
    applyZoom(bThumb, a.bannerPos || BANNER_POS, a.bannerZoom);
  });
  // Portrait and header image. Either can reuse the other's picture (the same
  // stored image, so nothing is imported twice).
  const pics = {
    image: { thumb, hint: '#imgHint', rm: '#imgRm', focus: iFocus, max: undefined, zoom: '#imgZoomRow' },
    banner: { thumb: bThumb, hint: '#bannerHint', rm: '#bannerRm', focus: bFocus, max: 2400, zoom: '#bannerZoomRow' },
  };
  const syncShare = () => {
    $('#bannerFromPortrait').hidden = !a.image || a.banner === a.image;
    $('#portraitFromBanner').hidden = !a.banner || a.image === a.banner;
  };
  const setPic = async (key, id) => {
    const p = pics[key];
    a[key] = id;
    a[key + 'Pos'] = null;
    if (id) p.thumb.src = await store.imageURL(id);
    p.thumb.hidden = $(p.hint).hidden = $(p.rm).hidden = !id;
    if (p.zoom) $(p.zoom).hidden = !id;
    p.focus.refresh();
    syncShare();
    dirty = true;
  };
  for (const [key, input] of [['image', '#imgFile'], ['banner', '#bannerFile']]) {
    $(input).onchange = async (e) => {
      const file = e.target.files[0];
      if (file) await setPic(key, await store.addImage(await prepareImage(file, pics[key].max)));
    };
    $(pics[key].rm).onclick = () => setPic(key, null);
  }
  $('#bannerFromPortrait').onclick = () => setPic('banner', a.image);
  $('#portraitFromBanner').onclick = () => setPic('image', a.banner);
  syncShare();

  // ---- Versions: the article before and after an event, say (js/versions.js).
  // Each version's summary, text, infobox and pictures are kept here while
  // editing (drafts), and written back to the article on Save. The main version's
  // content stays in the article's own keys; the others keep what differs.
  let loadedPics = {};
  function sameNow() {
    if (!vlist.length || curV === mainV().id) return null;
    return { name: mainV().name || 'the main version', fields: drafts.get(mainV().id).fields };
  }
  // What's on screen, into the current version's draft.
  const stash = () => {
    if (!curV) return;
    const d = drafts.get(curV), isMain = curV === mainV().id;
    d.summary = f.summary.value;
    d.body = f.body.value;
    d.fields = Object.fromEntries(readFields().filter(([, v]) => isMain || String(v).trim()));
    for (const k of ['image', 'banner']) {
      const now = picOf(a, k);
      if (isMain || d.pics[k] !== undefined || !samePic(now, loadedPics[k])) d.pics[k] = now;
    }
  };
  const showPic = async (key, pic) => {
    const p = pics[key];
    a[key] = pic.id; a[key + 'Pos'] = pic.pos; a[key + 'Zoom'] = pic.zoom;
    if (pic.id) p.thumb.src = await store.imageURL(pic.id);
    p.thumb.hidden = $(p.hint).hidden = $(p.rm).hidden = !pic.id;
    const range = $(p.zoom).querySelector('input');
    $(p.zoom).hidden = !pic.id;
    range.value = Math.round(zoomOf(pic.zoom) * 100);
    range.nextElementSibling.textContent = range.value + '%';
    applyZoom(p.thumb, pic.pos || (key === 'banner' ? BANNER_POS : undefined), pic.zoom);
    p.focus.refresh();
    syncShare();
  };
  // A version's draft, onto the screen.
  const loadVersion = async (id) => {
    const keep = dirty;
    curV = id;
    const d = drafts.get(id), M = drafts.get(mainV().id), isMain = id === mainV().id;
    f.summary.value = d.summary;
    f.summary.placeholder = !isMain && M.summary ? `Same as ${mainV().name || 'the main version'}: ${M.summary}` : '';
    f.body.value = d.body;
    if (mode === 'live' && live) live.setValue(d.body, 0, 0);
    if (mode === 'preview') pv.innerHTML = render(d.body, wid);
    drawFields(Object.entries(d.fields), f.type.value);
    for (const k of ['image', 'banner']) {
      loadedPics[k] = isMain ? d.pics[k] : d.pics[k] ?? M.pics[k];
      await showPic(k, loadedPics[k]);
    }
    drawVerBar();
    drawGuide();
    dirty = keep;
  };
  const verBar = $('#verBar');
  function drawVerBar() {
    if (!vlist.length) {
      verBar.innerHTML = `<button type="button" class="btn small quiet ver-add-first" data-ver-add>${icon('stack')} Add a version <small>for before and after an event</small></button>`;
      return;
    }
    verBar.innerHTML = `<div class="ver-tabs" role="tablist">${vlist.map((v) => `<button type="button" role="tab" aria-selected="${v.id === curV}" class="vt${v.id === curV ? ' on' : ''}" data-ver="${v.id}">
        ${esc(v.name || 'Untitled')}${v.main ? '<span class="ver-main" title="Opens first">Main</span>' : ''}${v.when ? `<small>${esc(v.when)}</small>` : ''}</button>`).join('')}
      <button type="button" class="btn small quiet" data-ver-add>${icon('plus')} Version</button>
      <span class="spacer"></span><button type="button" class="btn small quiet" data-ver-set title="Rename, reorder, make main or delete this version">${icon('sliders')} This version</button></div>`;
  }
  // Content for a new version: a copy of the one showing, or blank.
  const startFrom = (copy) => {
    const d = drafts.get(curV);
    if (!copy) return { summary: '', body: '', fields: {}, pics: {} };
    if (curV === mainV().id) return { summary: '', body: d.body, fields: {}, pics: {} };
    return structuredClone(d);
  };
  const versionDialog = (first) => modal(first ? 'Add a version' : 'New version', `<form class="form" id="verF">
      ${first ? `<p class="muted small" style="margin-top:0">Give this article a second version (a character before and after an event, say). Each version has its own summary, text, infobox values and pictures; the title, relationships, tags and dates are shared.</p>
      <div class="row"><label>This version is called<input name="mainName" placeholder="e.g. Queen" required></label><label>When <small>optional</small><input name="mainWhen" placeholder="e.g. From 1028"></label></div>` : ''}
      <div class="row"><label>${first ? 'The new version' : 'Name'}<input name="name" placeholder="e.g. Princess" required></label><label>When <small>optional</small><input name="when" placeholder="e.g. 1009 – 1028"></label></div>
      <label class="check"><input type="checkbox" name="copy" checked> Start from a copy of ${first ? 'this version' : `“${esc(vlist.find((v) => v.id === curV)?.name || '')}”`}</label>
      <div class="actions"><button type="button" class="btn quiet" data-cancel>Cancel</button><button class="btn primary">${icon('plus')} Add version</button></div></form>`, {
    onMount: (m, close) => {
      $('[data-cancel]', m).onclick = () => close(null);
      $('#verF', m).onsubmit = (e) => {
        e.preventDefault();
        const g = e.target;
        close({ mainName: g.mainName?.value.trim(), mainWhen: g.mainWhen?.value.trim(), name: g.name.value.trim(), when: g.when.value.trim(), copy: g.copy.checked });
      };
    },
  });
  verBar.addEventListener('click', async (e) => {
    const tab = e.target.closest('[data-ver]');
    if (tab && tab.dataset.ver !== curV) { stash(); await loadVersion(tab.dataset.ver); return; }
    if (e.target.closest('[data-ver-add]')) {
      const first = !vlist.length;
      const r = await versionDialog(first);
      if (!r) return;
      if (first) {
        const mid = uid();
        vlist.push({ id: mid, name: r.mainName, when: r.mainWhen || '', main: true });
        curV = mid;
        drafts.set(mid, { summary: '', body: '', fields: {}, pics: {} });
        stash();
      } else stash();
      const nid = uid();
      drafts.set(nid, startFrom(r.copy));
      vlist.splice(vlist.findIndex((v) => v.id === curV) + 1, 0, { id: nid, name: r.name, when: r.when || '' });
      await loadVersion(nid);
      dirty = true;
      return;
    }
    if (e.target.closest('[data-ver-set]')) settingsDialog();
  });
  // Make another version the main one: its content moves into the article's
  // own keys, and every other version is re-based on it.
  const promote = (newId) => {
    const oldM = mainV(), O = drafts.get(oldM.id), N = drafts.get(newId);
    const full = { summary: N.summary || O.summary, body: N.body, fields: { ...O.fields, ...N.fields }, pics: { image: N.pics.image ?? O.pics.image, banner: N.pics.banner ?? O.pics.banner } };
    const rebase = (D) => ({
      summary: (D.summary || O.summary) === full.summary ? '' : D.summary || O.summary,
      body: D.body,
      fields: Object.fromEntries(Object.entries({ ...O.fields, ...D.fields }).filter(([k, v]) => String(v ?? '').trim() && v !== full.fields[k])),
      pics: Object.fromEntries(['image', 'banner'].map((k) => { const p = D.pics[k] ?? O.pics[k]; return [k, samePic(p, full.pics[k]) ? undefined : p]; })),
    });
    for (const v of vlist) if (v.id !== oldM.id && v.id !== newId) drafts.set(v.id, rebase(drafts.get(v.id)));
    drafts.set(oldM.id, rebase({ ...O, pics: { ...O.pics } }));
    drafts.set(newId, full);
    oldM.main = false;
    vlist.find((v) => v.id === newId).main = true;
  };
  const settingsDialog = () => {
    const v = vlist.find((x) => x.id === curV);
    const i = vlist.indexOf(v);
    modal(`Version: ${v.name || 'Untitled'}`, `<form class="form" id="verS">
        <div class="row"><label>Name<input name="name" value="${esc(v.name || '')}" required></label><label>When <small>optional</small><input name="when" value="${esc(v.when || '')}"></label></div>
        <label class="check"><input type="checkbox" name="main" ${v.main ? 'checked disabled' : ''}> Main version <small>opens first; links, previews and search use it</small></label>
        <div class="actions"><button type="button" class="btn danger" data-del>${icon('trash')} Delete version</button>
          <button type="button" class="btn quiet" data-move="-1" ${i ? '' : 'disabled'}>${icon('caret-left')} Earlier</button>
          <button type="button" class="btn quiet" data-move="1" ${i < vlist.length - 1 ? '' : 'disabled'}>Later ${icon('caret-right')}</button>
          <span class="spacer"></span><button class="btn primary">Done</button></div></form>`, {
      onMount: (m, close) => {
        const g = $('#verS', m);
        $$('[data-move]', m).forEach((b) => b.onclick = () => {
          const j = i + +b.dataset.move;
          vlist.splice(i, 1);
          vlist.splice(j, 0, v);
          dirty = true; close(); drawVerBar();
        });
        $('[data-del]', m).onclick = async () => {
          if (!(await confirmDialog(`Delete the “${v.name}” version? Its text and infobox values go with it (until you save, Cancel brings them back).`, 'Delete version'))) return;
          stash();
          if (v.main) promote(vlist.find((x) => x !== v).id);
          vlist.splice(vlist.indexOf(v), 1);
          drafts.delete(v.id);
          dirty = true;
          close();
          if (vlist.length < 2) {
            // One left: it's simply the article again.
            const last = vlist[0];
            curV = last.id;
            await loadVersion(last.id);
            vlist.length = 0; drafts.clear(); curV = null;
            drawVerBar(); drawFields(readFields(), f.type.value);
          } else await loadVersion(mainV().id);
        };
        g.onsubmit = async (e) => {
          e.preventDefault();
          v.name = g.name.value.trim(); v.when = g.when.value.trim();
          dirty = true;
          close();
          if (g.main.checked && !v.main) { stash(); promote(v.id); await loadVersion(v.id); } else drawVerBar();
        };
      },
    });
  };
  drawVerBar();

  // Markdown helpers
  const body = f.body;
  $$('[data-md]').forEach((b) => { b.onclick = () => mdCommand(body, b.dataset.md); });
  $('#tableBtn').onclick = () => tableCommand(body);
  $('#statblockBtn').onclick = () => statblockCommand(body);
  // Script menu: handwriting and the world's fonts, each shown in itself.
  const menu = $('#scriptMenu');
  $('#scriptBtn').onclick = (e) => {
    e.stopPropagation();
    menu.innerHTML = scriptsFor(wid).map((sc) => `<button type="button" data-script="${esc(sc.name)}"><span style="font-family:${esc(sc.family)}">${esc(sc.label)}</span><small>${esc(sc.name)}</small></button>`).join('')
      + '<p class="small muted">Add fonts for runes in World settings.</p>';
    menu.hidden = !menu.hidden;
  };
  menu.onclick = (e) => {
    const b = e.target.closest('[data-script]');
    if (!b) return;
    menu.hidden = true;
    scriptCommand(body, b.dataset.script);
  };
  // Callout menu: wraps the selected lines (or a placeholder) in > [!type].
  const cmenu = $('#calloutMenu');
  $('#calloutBtn').onclick = (e) => { e.stopPropagation(); menu.hidden = true; cmenu.hidden = !cmenu.hidden; };
  cmenu.onclick = (e) => {
    const b = e.target.closest('[data-callout]');
    if (!b) return;
    cmenu.hidden = true;
    calloutCommand(body, b.dataset.callout);
  };
  f.addEventListener('click', (e) => { if (!e.target.closest('.md-script')) { menu.hidden = true; cmenu.hidden = true; } });

  // Editing views. Live shows formatting as you type (CodeMirror, loaded on
  // first use); Markdown is the plain textarea; Preview is read-only. The
  // textarea always holds the text: saving, the toolbar, the Script menu and
  // the writing guide all work on it, and Live is kept in step with it.
  let mode = 'markdown', lastEditMode = 'markdown', live = null, fromLive = false;
  const liveBox = $('#liveBody'), pv = $('.md-preview', f);
  const startLive = async () => {
    const { createLiveEditor } = await import('../../vendor/live-editor.js');
    live = createLiveEditor(liveBox, {
      doc: body.value,
      label: 'Article content',
      titles: () => store.articlesOf(wid).filter((x) => x.id !== a.id).flatMap((x) => [x.title, ...(x.aliases || []).map((al) => ({ label: al, detail: '→ ' + x.title }))]),
      isKnown: (t) => { const [title, sec] = t.split('#'); const x = store.byName(wid, title.trim()); return !!x && (sec == null || headingsOf(x.body).some((h) => h.toLowerCase() === sec.trim().toLowerCase())); },
      headings: (t) => headingsOf(store.byName(wid, t)?.body),
      fontFor: (n) => familyFor(n, wid),
      isHand: (n) => !!HANDS[n.toLowerCase()],
      onUpdate: (u) => {
        // Only real changes count: loading the same text into Live isn't an edit.
        if (u.docChanged && live.getValue() !== body.value) {
          fromLive = true;
          body.value = live.getValue();
          body.dispatchEvent(new Event('input', { bubbles: true }));
          fromLive = false;
        }
        const s = live.getSelection();
        body.setSelectionRange(s.from, s.to);
      },
    });
  };
  // A toolbar or guide change to the textarea is copied into Live.
  body.addEventListener('input', () => {
    if (mode !== 'live' || fromLive || !live) return;
    live.setValue(body.value, body.selectionStart, body.selectionEnd);
    live.focus();
  });
  const setMode = async (m) => {
    if (m === 'live' && !live) {
      try { await startLive(); } catch (err) { console.error(err); toast('Live editing couldn’t load; using Markdown'); m = 'markdown'; }
    }
    if (m === 'live') live.setValue(body.value, body.selectionStart, body.selectionEnd);
    mode = m;
    if (m !== 'preview') { lastEditMode = m; try { localStorage.setItem('wa.editMode', m); } catch { /* private mode */ } }
    body.hidden = m !== 'markdown';
    liveBox.hidden = m !== 'live';
    pv.hidden = m !== 'preview';
    if (m === 'preview') pv.innerHTML = render(body.value, wid);
    $$('.md-mode [data-mode]', f).forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
    $$('[data-md], #scriptBtn, #tableBtn, #statblockBtn', f).forEach((b) => { b.disabled = m === 'preview'; });
  };
  $('.md-mode', f).onclick = (e) => { const b = e.target.closest('[data-mode]'); if (b) setMode(b.dataset.mode); };
  let saved = 'live';
  try { saved = localStorage.getItem('wa.editMode') || 'live'; } catch { /* default */ }
  setMode(saved === 'markdown' ? 'markdown' : 'live');
  $$('.ac-target', f).forEach((ta) => attachAutocomplete(ta, wid));
  if (startVersion && vlist.some((v) => v.id === startVersion && !v.main)) loadVersion(startVersion);

  $('#del')?.addEventListener('click', async () => {
    if (!(await confirmDialog(`Delete “${a.title}”? You can restore it from Recently deleted.`))) return;
    await store.deleteArticle(a.id);
    state.guard = null;
    location.hash = `#/w/${wid}`;
  });

  f.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); f.requestSubmit(); } });
  f.onsubmit = async (e) => {
    e.preventDefault();
    const title = f.title.value.trim().replace(/[[\]|]/g, '');
    if (!title) return toast('Give it a title');
    const clash = store.byTitle(wid, title);
    if (clash && clash.id !== a.id) return toast(`Another article is already called “${title}”`);
    // Other names: each must be free (not another article's title or alias), or links would be ambiguous.
    const aliases = [...new Map(f.aliases.value.split(',').map((x) => x.trim().replace(/[[\]|#]/g, '')).filter((x) => x && x.toLowerCase() !== title.toLowerCase()).map((x) => [x.toLowerCase(), x])).values()];
    for (const al of aliases) {
      const other = store.byName(wid, al);
      if (other && other.id !== a.id) return toast(`“${al}” already leads to ${other.title}`);
    }
    // With versions, the main one's content goes in the article's own keys.
    if (vlist.length) stash();
    const M = vlist.length ? drafts.get(mainV().id) : null;
    const fields = {};
    if (M) Object.assign(fields, M.fields);
    else for (const [k, v] of readFields()) fields[k] = v;
    const seen = new Set();
    const relations = [];
    const onSource = new Map(); // incoming relationship id → note, for those left where they are
    for (const row of $$('.rel-row', relsEl)) {
      const r = { id: row.dataset.id, type: row.querySelector('.rt').value, target: row.querySelector('.rtarget').value, note: row.querySelector('.rnote').value.trim() };
      // A name with no article: kept as a name, and linked once an article has it.
      const name = row.querySelector('.rname')?.value.trim();
      if (!r.target && name) { const found = store.byName(wid, name); if (found && found.id !== a.id) r.target = found.id; else r.name = name; }
      const key = r.type + (r.target || 'name:' + (r.name || '').toLowerCase());
      if ((!r.target && !r.name) || seen.has(key)) continue;
      seen.add(key);
      const inc = row.dataset.from && incoming.find((i) => i.rel.id === r.id && i.from === row.dataset.from);
      // Unchanged apart from its note: it stays on the other article.
      if (inc && r.target === inc.from && r.type === REL_TYPES[inc.rel.type].inverse) { onSource.set(r.id, r.note); continue; }
      relations.push(inc ? { ...r, id: uid() } : r); // changed: now stored here
    }
    // The order, once it's been set: kept with the article (incoming ones too).
    const order = [...new Set($$('.rel-row', relsEl).map(rowKey))];
    if (reordered || a.relOrder?.length) a.relOrder = order;
    const s = readDate('start');
    const en = s ? readDate('end') : null;
    if (M) {
      for (const k of ['image', 'banner']) { a[k] = M.pics[k].id; a[k + 'Pos'] = M.pics[k].pos; a[k + 'Zoom'] = M.pics[k].zoom; }
      a.versions = vlist.map((v) => {
        if (v.main) return { id: v.id, name: v.name, when: v.when, main: true };
        const d = drafts.get(v.id);
        const out = { id: v.id, name: v.name, when: v.when, body: d.body };
        if (d.summary && d.summary !== M.summary) out.summary = d.summary;
        const own = Object.entries(d.fields).filter(([k, x]) => String(x ?? '').trim() && x !== M.fields[k]);
        if (own.length) out.fields = Object.fromEntries(own);
        for (const k of ['image', 'banner']) {
          if (d.pics[k] !== undefined && !samePic(d.pics[k], M.pics[k])) { out[k] = d.pics[k].id; out[k + 'Pos'] = d.pics[k].pos; out[k + 'Zoom'] = d.pics[k].zoom; }
        }
        return out;
      });
    } else delete a.versions;
    Object.assign(a, {
      title, aliases, type: f.type.value, parentId: f.parentId.value || null,
      summary: M ? M.summary : f.summary.value, body: M ? M.body : f.body.value, gmNotes: f.gmNotes.value,
      tags: [...new Set(f.tags.value.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean))],
      fields, relations,
      start: s?.y ?? null, startM: s?.m ?? null, startD: s?.d ?? null,
      end: en?.y ?? null, endM: en?.m ?? null, endD: en?.d ?? null,
      dateLabel: f.dateLabel.value.trim(),
      mapId: f.mapId ? f.mapId.value || null : a.mapId || null,
    });
    // Changed on another device while this was open: keep both versions.
    const cur = !isNew && store.article(a.id);
    if (cur && cur.updatedAt !== baseAt) {
      const theirs = JSON.stringify(store.contentOf(cur));
      delete a.conflict;
      if (cur.conflict) a.conflict = cur.conflict;
      else if (theirs !== baseContent && theirs !== JSON.stringify(store.contentOf(a))) {
        a.conflict = { theirs: store.contentOf(cur), theirsAt: cur.updatedAt, at: Date.now() };
      }
    }
    await store.save('articles', a);
    // Update the other articles whose relationships were removed, moved here or re-noted.
    for (const from of new Set(incoming.map((i) => i.from))) {
      const src = store.article(from);
      if (!src) continue;
      const next = (src.relations || []).flatMap((r) => {
        if (r.target !== a.id || !incoming.some((i) => i.rel.id === r.id)) return [r];
        if (!onSource.has(r.id)) return [];
        return [{ ...r, note: onSource.get(r.id) }];
      });
      if (JSON.stringify(next) !== JSON.stringify(src.relations || [])) await store.save('articles', { ...src, relations: next });
    }
    if (a.conflict && !cur?.conflict && cur) toast('This article also changed on another device. Both versions are kept for you to resolve.', 7000);
    if (prompt) await recordAnswer(wid, prompt.key, a.id);
    if (!isNew && oldTitle && oldTitle.trim().toLowerCase() !== title.toLowerCase()) {
      await store.renameReferences(wid, oldTitle, title);
    }
    dirty = false;
    state.guard = null;
    toast('Saved');
    location.hash = `#/w/${wid}/a/${a.id}${vlist.length && curV !== mainV().id ? `?v=${encodeURIComponent(curV)}` : ''}`;
  };
}

// Selected words on one line become {{Name|words}}; anything else becomes a
// :::Name block on its own lines.
function scriptCommand(ta, name) {
  const { selectionStart: s, selectionEnd: e, value: v } = ta;
  const sel = v.slice(s, e);
  let insert, cs, ce;
  if (sel && !sel.includes('\n')) {
    insert = `{{${name}|${sel}}}`;
    cs = s + name.length + 3; ce = cs + sel.length;
  } else {
    const before = s && v[s - 1] !== '\n' ? '\n\n' : (s && v[s - 2] !== '\n' ? '\n' : '');
    const inner = sel || 'Written text';
    insert = `${before}:::${name}\n${inner}\n:::\n`;
    cs = s + before.length + name.length + 4; ce = cs + inner.length;
  }
  ta.value = v.slice(0, s) + insert + v.slice(e);
  ta.focus();
  ta.setSelectionRange(cs, ce);
  ta.dispatchEvent(new Event('input', { bubbles: true }));
}

function calloutCommand(ta, type) {
  const { selectionStart: s, selectionEnd: e, value: v } = ta;
  const start = v.lastIndexOf('\n', s - 1) + 1;
  const endNl = v.indexOf('\n', Math.max(e - 1, s));
  const end = endNl < 0 ? v.length : endNl;
  const lines = e > s ? v.slice(start, end).split('\n') : ['Write here.'];
  const before = start && v[start - 2] !== '\n' ? '\n' : '';
  const block = `${before}> [!${type}]\n${lines.map((l) => '> ' + l).join('\n')}`;
  const from = e > s ? start : s, to = e > s ? end : s;
  const pre = e > s || !v.slice(0, s).trim() || v[s - 1] === '\n' ? '' : '\n\n';
  ta.value = v.slice(0, from) + pre + block + (v.slice(to).startsWith('\n') || !v.slice(to) ? '' : '\n') + v.slice(to);
  const at = from + pre.length + before.length + `> [!${type}]\n> `.length;
  ta.focus();
  ta.setSelectionRange(at, e > s ? at : at + 'Write here.'.length);
  ta.dispatchEvent(new Event('input', { bubbles: true }));
}

function mdCommand(ta, cmd) {
  const { selectionStart: s, selectionEnd: e, value: v } = ta;
  const sel = v.slice(s, e);
  const lineStart = v.lastIndexOf('\n', s - 1) + 1;
  let text, cs, ce;
  const wrap = (l, r, ph) => { const inner = sel || ph; text = v.slice(0, s) + l + inner + r + v.slice(e); cs = s + l.length; ce = cs + inner.length; };
  const prefix = (p) => { text = v.slice(0, lineStart) + p + v.slice(lineStart); cs = s + p.length; ce = e + p.length; };
  // A heading button sets the line's level: it replaces an existing heading
  // mark, and pressing the same level again turns the heading off.
  const heading = (level) => {
    const old = /^(#{2,6}[ \t]*(?=[^#\s])|#{1,6}[ \t]+)/.exec(v.slice(lineStart))?.[0] || ''; // "##Title" counts too
    const p = old.trim() === '#'.repeat(level) ? '' : '#'.repeat(level) + ' ';
    text = v.slice(0, lineStart) + p + v.slice(lineStart + old.length);
    const shift = (x) => Math.max(lineStart + p.length, x - old.length + p.length);
    cs = shift(s); ce = shift(e);
  };
  switch (cmd) {
    case 'bold': wrap('**', '**', 'bold text'); break;
    case 'italic': wrap('*', '*', 'italic text'); break;
    case 'link': wrap('[[', ']]', 'Article title'); break;
    case 'h2': heading(2); break;
    case 'h3': heading(3); break;
    case 'ul': prefix('- '); break;
    case 'quote': prefix('> '); break;
    case 'hr': text = v.slice(0, s) + '\n\n---\n\n' + v.slice(e); cs = ce = s + 7; break;
  }
  ta.value = text;
  ta.focus();
  ta.setSelectionRange(cs, ce);
  ta.dispatchEvent(new Event('input', { bubbles: true }));
}

// Suggest article titles while typing inside [[ … ]].
function attachAutocomplete(ta, wid) {
  if (ta.parentNode.classList?.contains('ac-wrap')) return; // already wired
  const wrap = document.createElement('div');
  wrap.className = 'ac-wrap';
  ta.parentNode.insertBefore(wrap, ta);
  wrap.appendChild(ta);
  const pop = document.createElement('ul');
  pop.className = 'ac-pop';
  pop.hidden = true;
  wrap.appendChild(pop);
  let items = [], idx = 0, startPos = 0;

  // Where the caret is inside the textarea (px from its top-left), measured
  // with a hidden copy of the text laid out the same way.
  const caretPos = () => {
    const cs = getComputedStyle(ta);
    const m = document.createElement('div');
    for (const k of ['font', 'letterSpacing', 'wordSpacing', 'lineHeight', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderLeftWidth', 'borderRightWidth', 'boxSizing', 'tabSize', 'textIndent']) m.style[k] = cs[k];
    Object.assign(m.style, { position: 'absolute', visibility: 'hidden', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', width: ta.clientWidth + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth) + 'px', top: '0', left: '-9999px' });
    m.textContent = ta.value.slice(0, ta.selectionStart);
    const mark = document.createElement('span');
    mark.textContent = '\u200b';
    m.appendChild(mark);
    document.body.appendChild(m);
    const pos = { top: mark.offsetTop - ta.scrollTop, left: mark.offsetLeft, line: parseFloat(cs.lineHeight) || 24 };
    m.remove();
    return pos;
  };
  // The list opens just below the line being typed on, not below the whole box.
  const place = () => {
    const c = caretPos();
    pop.style.top = Math.min(c.top + c.line + 4, ta.offsetHeight) + 'px';
    pop.style.left = Math.max(0, Math.min(c.left - 8, ta.clientWidth - 280)) + 'px';
  };

  const close = () => { pop.hidden = true; items = []; };
  const choose = (title) => {
    const caret = ta.selectionStart;
    const after = ta.value.slice(caret);
    const closing = after.startsWith(']]') ? '' : ']]';
    ta.value = ta.value.slice(0, startPos) + title + closing + after;
    const pos = startPos + title.length + 2;
    ta.setSelectionRange(pos, pos);
    ta.focus();
    close();
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const update = () => {
    if (ta.hidden) return close(); // Live mode has its own suggestions
    const before = ta.value.slice(0, ta.selectionStart);
    const m = before.match(/\[\[([^\]|#\n]*)$/);
    if (!m) return close();
    startPos = ta.selectionStart - m[1].length;
    const q = m[1].toLowerCase();
    const titles = store.articlesOf(wid).flatMap((x) => store.namesOf(x));
    items = titles.filter((t) => t.toLowerCase().includes(q))
      .sort((x, y) => (y.toLowerCase().startsWith(q) - x.toLowerCase().startsWith(q)) || x.localeCompare(y)).slice(0, 8);
    if (m[1].trim() && !titles.some((t) => t.toLowerCase() === q.trim())) items.push(m[1].trim());
    if (!items.length) return close();
    idx = 0;
    draw();
    place();
  };
  const draw = () => {
    pop.hidden = false;
    pop.innerHTML = items.map((t, i) => {
      const exists = store.byName(wid, t);
      const alias = exists && exists.title.toLowerCase() !== t.toLowerCase();
      return `<li class="${i === idx ? 'on' : ''}" data-i="${i}">${exists ? `${typeIcon(exists.type)} ${esc(t)}${alias ? ` <small class="muted">→ ${esc(exists.title)}</small>` : ''}` : `${icon('plus')} New article: ${esc(t)}`}</li>`;
    }).join('');
  };
  ta.addEventListener('input', update);
  ta.addEventListener('click', update);
  ta.addEventListener('blur', () => setTimeout(close, 150));
  ta.addEventListener('keydown', (e) => {
    if (pop.hidden) return;
    if (e.key === 'ArrowDown') { idx = (idx + 1) % items.length; draw(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { idx = (idx - 1 + items.length) % items.length; draw(); e.preventDefault(); }
    else if (e.key === 'Enter' || e.key === 'Tab') { choose(items[idx]); e.preventDefault(); }
    else if (e.key === 'Escape') { close(); e.preventDefault(); }
  });
  pop.addEventListener('mousedown', (e) => {
    const li = e.target.closest('li');
    if (li) { e.preventDefault(); choose(items[+li.dataset.i]); }
  });
}
