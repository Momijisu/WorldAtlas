// The Book page: a PDF of the world. Opening it from the world overview and from
// an article, its pages (laid out by Paged.js) with a contents list that has page
// numbers (where each template starts), secrets left out unless chosen (and never remembered), the Fantasy book's
// parchment texture (optional), leaving out a
// template, an article or a heading (kept with the world), links between
// articles inside the book, hidden map pins, pages shared or of their own,
// maps at the back or at the top of their article, the index, a page shown large, the
// looks, and printing only the pages. Runs in Firefox and WebKit too when Playwright has them installed.
const { run, check, openExample, go, store } = require('./lib');

run('book: export a PDF', async ({ newPage }) => {
  const p = await newPage();
  const wid = await openExample(p);
  const ids = await store(p, (s, w) => Object.fromEntries(['Queen Ysolde', 'Varenhold', 'Mother Wick', 'Lantern Guild'].map((t) => [t, s.byTitle(w, t).id])), wid);
  const settled = async () => {
    await p.waitForTimeout(400);
    await p.waitForFunction(() => !document.querySelector('#bkMain.busy') && document.querySelector('.bk-render.ready, .bk-empty'), null, { timeout: 30000 });
  };
  const text = () => p.evaluate(() => document.querySelector('.pagedjs_pages')?.textContent || '');
  const book = () => store(p, (s, w) => s.world(w).book || {}, wid);
  const has = (id) => p.evaluate((i) => !!document.querySelector(`.pagedjs_pages #pa-${i}`), id);

  // ---- from the world overview
  await go(p, `#/w/${wid}`);
  await p.click('.hero a[href$="/book"]');
  await settled();
  const pages = await p.$$eval('.pagedjs_page', (l) => l.length);
  check('the Book page lays out the whole world as pages', pages > 10, pages);
  check('pages are A4 unless Letter is chosen', await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--pagedjs-width').trim()) === '210mm');
  const flow = await p.evaluate(() => {
    const run = document.querySelector('.pagedjs_pages .pa-run');
    return { arts: run?.querySelectorAll('.pa-head').length, cols: run && getComputedStyle(run).columnCount, heads: [...document.querySelectorAll('.pagedjs_pages .pa-run .pa-head')].every((h) => getComputedStyle(h).columnSpan === 'none') };
  });
  check('articles sharing pages run on through the Fantasy book’s two columns, titles in a column', flow.arts > 1 && flow.cols === '2' && flow.heads, flow);
  const nums = await p.evaluate(() => [...document.querySelectorAll('.pagedjs_page')].slice(1).every((pg) => /counter\(page\)/.test(getComputedStyle(pg.querySelector(pg.classList.contains('pagedjs_left_page') ? '.pagedjs_margin-bottom-left .pagedjs_margin-content' : '.pagedjs_margin-bottom-right .pagedjs_margin-content'), '::after').content)));
  check('every page but the cover has its number in the outer corner', nums);
  check('it has a cover and a contents list', await p.$('.pagedjs_page .pc') !== null && (await text()).includes('Contents'));
  const num = await p.evaluate(() => {
    const a = [...document.querySelectorAll('.pt li a')].find((x) => x.textContent.includes('Characters'));
    const target = document.querySelector(a.getAttribute('href'));
    return { shown: getComputedStyle(a, '::after').content, page: target?.closest('.pagedjs_page')?.dataset.pageNumber, first: target?.querySelector('h1')?.textContent, articles: [...document.querySelectorAll('.pt li a')].some((x) => x.textContent.includes('Queen Ysolde')) };
  });
  check('the contents list gives the page each template starts on, not every article', num.page && /^counter\(target-counter-/.test(num.shown) && num.first === 'Ilsabet of the Marches' && !num.articles, num);
  const box = await p.evaluate(() => {
    const boxes = [...document.querySelectorAll('.pagedjs_pages .pa-box dl')];
    const firstRows = boxes.flatMap((dl) => [...dl.children].filter((el, i, l) => i === 0 || l[i - 1].classList.contains('ib-sec') || (el.tagName === 'DD' && (i === 1 || l[i - 2]?.classList.contains('ib-sec')))));
    const apart = boxes.every((dl) => [...dl.querySelectorAll('dt')].every((dt) => dt.nextElementSibling.getBoundingClientRect().left >= dt.getBoundingClientRect().right - 1 && dt.scrollWidth <= dt.clientWidth + 1 && parseFloat(getComputedStyle(dt).paddingRight) > 0));
    return { boxes: boxes.length, ruled: firstRows.filter((el) => parseFloat(getComputedStyle(el).borderTopWidth) > 0).length, apart };
  });
  check('an infobox has no rule above its first row or under a section’s name, and its labels stand apart from their values', box.boxes > 3 && !box.ruled && box.apart, box);
  check('secrets are left out by default', !(await text()).includes('floating engine is failing'));

  // ---- links
  const links = await p.evaluate((ids) => {
    const ysolde = document.getElementById('pa-' + ids['Queen Ysolde']);
    return { inBook: !!document.querySelector(`.pagedjs_pages a[href="#pa-${ids['Varenhold']}"]`), anyAppLinks: !!document.querySelector('.pagedjs_pages a[href^="#/"]'), ysolde: !!ysolde };
  }, ids);
  check('links between articles in the book jump to their page', links.inBook && links.ysolde, links);
  check('no link leads back into the app', !links.anyAppLinks);

  // ---- secrets: shown when chosen, never remembered
  await p.click('[data-k="gm"]');
  await settled();
  check('ticking Secrets & GM notes adds them', (await text()).includes('floating engine is failing'));
  await p.waitForTimeout(700);
  check('the choice of secrets isn’t kept with the world', !('gm' in await book()));

  // ---- leaving out a template, and an article
  await p.click('[data-k="t:character"]');
  await settled();
  check('unticking Characters leaves them out', !await has(ids['Queen Ysolde']) && await has(ids['Varenhold']));
  await p.waitForTimeout(700);
  check('the choice is kept with the world', (await book()).skipTypes?.includes('character'), await book());
  await go(p, `#/w/${wid}`);
  await go(p, `#/w/${wid}/book`);
  await settled();
  check('…and still there when the page opens again, secrets off again', !await has(ids['Queen Ysolde']) && !(await p.isChecked('[data-k="gm"]')));
  check('templates’ checkboxes show what’s ticked', !(await p.isChecked('[data-k="t:character"]')) && await p.isChecked('[data-k="t:location"]'));
  await p.click('[data-k="t:character"]');
  await settled();
  await p.uncheck(`[data-k="a:${ids['Mother Wick']}"]`);
  await settled();
  check('unticking one article leaves only it out', !await has(ids['Mother Wick']) && await has(ids['Queen Ysolde']));
  check('a link to an article left out becomes plain text', await p.evaluate((id) => !document.querySelector(`.pagedjs_pages a[href="#pa-${id}"]`) && [...document.querySelectorAll('.pagedjs_pages .wl')].some((x) => x.textContent === 'Mother Wick'), ids['Mother Wick']));

  // ---- leaving out a heading, for one article
  await p.click(`[data-heads="${ids['Queen Ysolde']}"]`);
  await p.uncheck(`[data-k="h:${ids['Queen Ysolde']}:fears"]`);
  await settled();
  const t2 = await text();
  check('unticking a heading leaves out its section', !t2.includes('She fears the dark') && t2.includes('A letter, never sent') && t2.includes('Personality'));
  await p.waitForTimeout(700);
  check('…kept for that article', JSON.stringify((await book()).dropArt?.[ids['Queen Ysolde']]) === '["fears"]');

  // ---- a heading in every article of a template
  await go(p, `#/w/${wid}`);
  await store(p, async (s, [w, id]) => { const a = s.article(id); await s.save('articles', { ...a, body: a.body + '\n\n## Fears\nNothing at all.' }); }, [wid, ids['Mother Wick']]);
  await store(p, async (s, w) => { const x = s.world(w); await s.save('worlds', { ...x, book: { ...x.book, picks: {}, dropArt: {} } }); }, wid);
  await go(p, `#/w/${wid}/book`);
  await settled();
  check('a heading two characters share is listed for the template', (await p.textContent('.bk-cat-heads')).includes('Fears') && (await text()).includes('Nothing at all.'));
  await p.uncheck('[data-k="th:character:fears"]');
  await settled();
  const t3 = await text();
  check('unticking a heading for a whole template leaves it out of each', !t3.includes('Nothing at all.') && !t3.includes('She fears the dark') && (await book()).dropType?.character?.includes('fears'));

  // ---- maps: hidden pins aren't drawn, but stay in the key
  await p.waitForTimeout(700);
  await go(p, `#/w/${wid}`);
  await store(p, async (s, w) => { const m = s.mapsOf(w)[0]; await s.save('maps', { ...m, pins: m.pins.map((x, i) => (i === 0 ? { ...x, hide: true } : x)) }); }, wid);
  await go(p, `#/w/${wid}/book`);
  await settled();
  const map = await p.evaluate(() => ({ drawn: document.querySelectorAll('.pagedjs_pages .pm-img .pin').length, key: document.querySelectorAll('.pagedjs_pages .pm-key li').length }));
  check('a hidden pin isn’t drawn on the map, but is in its key', map.drawn === 3 && map.key === 6, map);
  const look = await p.evaluate(() => {
    const box = document.querySelector('.pagedjs_pages .pm-img.map-box');
    const pages = new Set([...document.querySelectorAll('.pagedjs_pages .pm-img .pin, .pagedjs_pages .pm-key')].map((x) => x.closest('.pagedjs_page').dataset.pageNumber));
    return { numbered: !!box?.querySelector('.pin.numbered .pin-badge b'), regions: box?.querySelectorAll('.region').length, labels: box?.querySelectorAll('.region-label').length, groups: [...document.querySelectorAll('.pagedjs_pages .pm-gname')].map((g) => g.textContent), onePage: pages.size === 1 };
  });
  check('the map is drawn as on the map page: its own markers, region fills and names', look.numbered && look.regions === 2 && look.labels === 2, look);
  check('its key is grouped as on the map page', look.groups.join() === 'Locations,Settlements', look.groups);
  check('the map, its markers and its key stay on one page', look.onePage);

  // ---- pages shared, or of their own
  const pageOf = (sel) => p.evaluate((q) => { const el = document.querySelector(q); return [...document.querySelectorAll('.pagedjs_page')].indexOf(el?.closest('.pagedjs_page')); }, sel);
  const heads = (i) => p.evaluate((n) => document.querySelectorAll('.pagedjs_page')[n].querySelectorAll('.pa-head').length, i);
  check('short articles share a page', await p.evaluate(() => [...document.querySelectorAll('.pagedjs_page')].some((pg) => pg.querySelectorAll('.pa-head').length > 1)));
  const ysPage = await pageOf(`#pa-${ids['Queen Ysolde']}`);
  await p.click(`[data-own="${ids['Queen Ysolde']}"]`);
  await settled();
  const ys = await pageOf(`#pa-${ids['Queen Ysolde']}`);
  check('an article given a page of its own starts one, and nothing shares it', ys >= ysPage && await heads(ys) === 1 && await p.evaluate(() => document.querySelector('.pagedjs_pages .pa.own') !== null), [ysPage, ys]);
  await p.waitForTimeout(700);
  check('…kept with the world', (await book()).own?.[ids['Queen Ysolde']] === true);
  await p.click('[data-k="p:ownPages"]');
  await settled();
  check('“Every article on a page of its own” gives each one a page', await p.evaluate(() => [...document.querySelectorAll('.pagedjs_page')].every((pg) => pg.querySelectorAll('.pa-head').length <= 1)));
  await p.click('[data-k="p:ownPages"]');
  await settled();

  // ---- maps: at the back, or after the article they're attached to
  const order = () => p.evaluate(() => [...document.querySelectorAll('.pagedjs_pages section.pa, .pagedjs_pages section.pm, .pagedjs_pages section.pix')].map((x) => [x, x.id || x.querySelector(':scope > .pa-open')?.id]).filter(([, id]) => id).map(([x, id]) => x.className.split(' ')[0] + ':' + id));
  let o = await order();
  check('a map attached to no article goes in the appendix, before the index', o.at(-2).startsWith('pm:') && o.at(-1) === 'pix:p-index' && (await p.textContent('.pagedjs_pages .pm .pa-type')).includes('Appendix'), o.slice(-3));
  const mid = await store(p, async (s, [w, id]) => { const m = s.mapsOf(w)[0]; await s.save('articles', { ...s.article(id), mapId: m.id }); return m.id; }, [wid, ids['Varenhold']]);
  await go(p, `#/w/${wid}`);
  await go(p, `#/w/${wid}/book`);
  await settled();
  o = await order();
  const top = () => p.evaluate(([aid, m]) => { const x = document.querySelector(`#pa-${aid}`); const map = document.querySelector(`#pm-${m}`); return { inArticle: !!x?.contains(map), afterTitle: x?.querySelector('.pa-head')?.nextElementSibling === map, page: !!document.querySelector('.pagedjs_pages section.pm') }; }, [ids['Varenhold'], mid]);
  let t = await top();
  const inCol = () => p.evaluate(() => { const m = document.querySelector('.pagedjs_pages .pa-map'); return { col: m?.classList.contains('in-col'), span: m && getComputedStyle(m).columnSpan, wide: !!m?.closest('.pa-open.wide'), run: !!m?.closest('.pa-run') }; });
  let c = await inCol();
  check('a map attached to an article sits under its title, in one of its columns to start with', t.inArticle && t.afterTitle && !t.page && c.col && c.span === 'none' && !c.wide && c.run, { t, c });
  await p.click('[data-open="t:location"][aria-expanded="false"]');
  check('…and its article’s row says so, with the choice of where', await p.evaluate(([m, aid]) => document.querySelector(`.bk-mapline [data-place="${m}"]`)?.closest('li')?.querySelector('[data-k]')?.dataset.k === 'a:' + aid, [mid, ids['Varenhold']]));
  await p.click('[data-open="t:location"]');
  check('an article’s page number is the page its title is on', await p.evaluate((aid) => {
    const a = [...document.querySelectorAll('.pagedjs_pages .pix li a')].find((x) => x.getAttribute('href') === '#pa-' + aid);
    const title = document.getElementById('pa-' + aid);
    return !!a && title.querySelector('.pa-head h1') && /counter\(target-counter-/.test(getComputedStyle(a, '::after').content);
  }, ids['Varenhold']));
  await p.click('.bk-row [data-open="maps"]');
  await p.selectOption(`.bk-tree > li > ul [data-place="${mid}"]`, 'top');
  await settled();
  t = await top(); c = await inCol();
  check('…or across the top of it', t.inArticle && !c.col && c.wide && !c.run && (await book()).place?.[mid] === 'top', { t, c });
  await p.selectOption(`.bk-tree > li > ul [data-place="${mid}"]`, 'column');
  await settled();
  check('…back in a column: the book-wide choice, so not kept for the map', (await inCol()).col && !((await book()).place || {})[mid]);
  await p.selectOption('[data-mapplace]', 'top');
  await settled();
  c = await inCol();
  check('“Maps in their articles” sets where every attached map goes', c.wide && !c.col && (await book()).mapPlace === 'top', c);
  await p.selectOption('[data-mapplace]', 'column');
  await settled();
  check('…and across two pages is a choice for it too', await p.$(`[data-place="${mid}"] option[value="spread"]`) !== null);
  await p.selectOption(`.bk-tree > li > ul [data-place="${mid}"]`, 'page');
  await settled();
  o = await order();
  check('…or, given a page of its own, comes right after it', o[o.indexOf(`pa:pa-${ids['Varenhold']}`) + 1] === `pm:pm-${mid}` && await p.evaluate(() => !!document.querySelector('.pagedjs_pages .pm.own')), o);
  await store(p, async (s, [w, id]) => { await s.save('articles', { ...s.article(id), mapId: null }); }, [wid, ids['Varenhold']]);
  await go(p, `#/w/${wid}`);
  await go(p, `#/w/${wid}/book`);
  await settled();
  check('maps in the appendix have a page of their own', await p.evaluate(() => !!document.querySelector('.pagedjs_pages .pm.own')));
  await p.click('.bk-row [data-open="maps"]');
  await p.click(`[data-own="${mid}"]`);
  await settled();
  check('…unless marked to share one', await p.evaluate(() => document.querySelector('.pagedjs_pages .pm') && !document.querySelector('.pagedjs_pages .pm.own')));
  await p.click(`[data-own="${mid}"]`);
  // across two facing pages
  await p.click(`[data-spread="${mid}"]`);
  await settled();
  const spread = await p.evaluate(() => {
    const all = [...document.querySelectorAll('.pagedjs_page')];
    const l = document.querySelector('.pagedjs_pages .pm-half.left'), r = document.querySelector('.pagedjs_pages .pm-half.right');
    const lp = l?.closest('.pagedjs_page'), rp = r?.closest('.pagedjs_page');
    const edge = (pg, side) => Math.abs(pg.querySelector('.pm-img').getBoundingClientRect()[side] - pg.getBoundingClientRect()[side]) < 2;
    return { left: lp?.classList.contains('pagedjs_left_page'), next: all.indexOf(rp) === all.indexOf(lp) + 1, fold: lp && edge(lp, 'right') && edge(rp, 'left'),
      pins: (l?.querySelectorAll('.pin').length || 0) + (r?.querySelectorAll('.pin').length || 0), key: !!r?.querySelector('.pm-key'), title: l?.querySelector('h1')?.textContent };
  });
  const shownPins = await store(p, (s, [w, id]) => (s.map(id).pins || []).filter((x) => !x.hide).length, [wid, mid]);
  check('a map can go across two facing pages: from a left-hand page, its halves meeting at the fold, each with its own markers, the key after', spread.left && spread.next && spread.fold && spread.pins === shownPins && spread.key && !!spread.title, { spread, shownPins });
  await p.waitForTimeout(700);
  check('…kept with the world', (await book()).place?.[mid] === 'spread');
  await p.click(`[data-spread="${mid}"]`);
  await settled();
  check('…and back on one page', !await p.$('.pagedjs_pages .pm.spread') && !((await book()).place || {})[mid]);

  // ---- the book's order: drag (or arrow keys on) a grip
  const titles = () => p.evaluate(() => [...document.querySelectorAll('.pagedjs_pages .pa-head h1')].map((h) => h.textContent));
  let ts = await titles();
  check('articles start in A–Z order within their template', ts.indexOf('Prince Corin') + 1 === ts.indexOf('Queen Ysolde'), ts);
  await p.focus(`[data-grip="a:${ids['Queen Ysolde']}"]`);
  await p.keyboard.press('ArrowUp');
  await settled();
  ts = await titles();
  check('an article’s grip and ↑ move it up in the book', ts.indexOf('Queen Ysolde') + 1 === ts.indexOf('Prince Corin') && await p.evaluate((id) => document.activeElement?.dataset.grip === 'a:' + id, ids['Queen Ysolde']), ts);
  await p.waitForTimeout(700);
  check('…kept with the world', ((await book()).order?.arts?.character || []).indexOf(ids['Queen Ysolde']) === 3, (await book()).order);
  // templates, by dragging: Locations above Characters
  const tocOrder = () => p.evaluate(() => [...document.querySelectorAll('.pagedjs_pages .pt ol:first-of-type li')].map((l) => l.textContent.trim()));
  check('Characters come first to start with', (await tocOrder())[0] === 'Characters', await tocOrder());
  const from = await p.locator('[data-grip="t:location"]').boundingBox();
  const to = await p.locator('li[data-type="character"] > .bk-row').boundingBox();
  await p.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await p.mouse.down();
  await p.mouse.move(from.x + 5, to.y + 2, { steps: 8 });
  await p.mouse.up();
  await settled();
  const toc = await tocOrder();
  check('dragging a template’s grip moves it, and its articles, in the book and its contents', toc[0] === 'Locations' && toc[1] === 'Characters' && (await titles())[0] === 'Gloamwood', toc);
  // each template starts a new page
  const starts = () => p.evaluate(() => [...document.querySelectorAll('.pagedjs_pages .type-start')].map((x) => { const pg = x.closest('.pagedjs_page'); return pg.querySelector('.pa-head') === x.querySelector('.pa-head'); }));
  let st = await starts();
  check('each template starts a new page', st.length > 3 && st.every(Boolean), st);
  await p.click('[data-k="p:typePage"]');
  await settled();
  check('…unless that’s turned off', !(await starts()).length && (await book()).parts.typePage === false);
  await p.click('[data-k="p:typePage"]');
  await p.click('[data-az]');
  await settled();
  ts = await titles();
  check('“Back to A–Z” puts them back in their usual order', (await tocOrder())[0] === 'Characters' && ts.indexOf('Prince Corin') + 1 === ts.indexOf('Queen Ysolde') && !await p.$('[data-az]'), ts);

  // ---- the index
  const ix = await p.evaluate(() => {
    const box = document.querySelector('.pagedjs_pages .pix');
    const a = [...box.querySelectorAll('a')].find((x) => x.textContent.includes('Queen Ysolde') && !x.textContent.includes('see'));
    const target = document.querySelector(a.getAttribute('href'));
    return { last: box.closest('.pagedjs_page') === [...document.querySelectorAll('.pagedjs_page')].at(-1), shown: getComputedStyle(a, '::after').content, page: target?.closest('.pagedjs_page')?.dataset.pageNumber, see: box.textContent.includes('see Queen Ysolde'), toc: !!document.querySelector('.pt a[href="#p-index"]') };
  });
  check('an index at the back gives each article’s page, its other names pointing to it', ix.last && ix.page && /^counter\(target-counter-/.test(ix.shown) && ix.see && ix.toc, ix);

  // ---- a page, large
  await p.click('.pagedjs_page >> nth=2');
  check('clicking a page shows it large', (await p.textContent('.bk-lb-num')).startsWith('Page 3 of') && await p.$('.bk-lb .pagedjs_page') !== null);
  await p.keyboard.press('ArrowRight');
  check('…→ for the next', (await p.textContent('.bk-lb-num')).startsWith('Page 4 of'));
  await p.keyboard.press('Escape');
  check('…Esc closes it', await p.$('.bk-lb') === null);

  // ---- the Fantasy book's parchment texture
  const bg = () => p.evaluate(() => getComputedStyle(document.querySelector('.pagedjs_page')).backgroundImage);
  check('the Fantasy book’s pages have a parchment texture', (await bg()).includes('parchment.jpg'), await bg());
  await p.uncheck('[data-k="texture"]');
  await settled();
  check('…which can be turned off, for plain pages', (await bg()) === 'none' && (await book()).texture === false, await bg());
  await p.emulateMedia({ media: 'print' });
  check('…when printed too', (await bg()) === 'none');
  await p.emulateMedia({ media: 'screen' });
  await p.check('[data-k="texture"]');
  await settled();
  check('…and on again', (await bg()).includes('parchment.jpg') && (await book()).texture === true);

  // ---- looks
  await p.click('[data-look="ink"]');
  await settled();
  check('choosing a look changes the pages and is kept', await p.$('.pagedjs_pages .book.look-ink') !== null && (await book()).look === 'ink');
  check('a look without a texture doesn’t offer one', await p.$('[data-k="texture"]') === null);
  await p.click('[data-page="letter"]');
  await settled();
  const size = () => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--pagedjs-width').trim());
  check('Letter pages', (await book()).page === 'letter' && await size() === '8.5in', await size());
  await p.click('[data-page="a4"]');
  await settled();
  check('A4 pages', (await book()).page === 'a4' && await size() === '210mm', await size());

  // ---- a long book: pages show as they're laid out, and a change made
  // meanwhile stops the layout under way rather than waiting for it
  const styles = () => p.$$eval('style[data-pagedjs-inserted-styles]', (l) => l.length);
  const before = await styles();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.click('[data-look="tome"]');
  const live = await p.waitForFunction(() => document.querySelector('#bkMain.busy .bk-stage')
    && document.querySelectorAll('.bk-render.ready .pagedjs_page:not(.bk-old)').length >= 1
    && /so far/.test(document.querySelector('#bkCount').textContent), null, { timeout: 30000, polling: 20 }).then(() => true, () => false);
  check('pages show in the preview as they’re laid out, earlier ones dimmed until replaced', live);
  const lbCount = await p.evaluate(() => {
    document.querySelector('#bkPages > .bk-render .pagedjs_page').click();
    const r = { said: document.querySelector('.bk-lb-num')?.textContent, shown: document.querySelectorAll('#bkPages > .bk-render .pagedjs_page').length };
    document.querySelector('.bk-lb .lightbox-close')?.click();
    return r;
  });
  check('…a page opened meanwhile counts only the pages on show', lbCount.said === `Page 1 of ${lbCount.shown}`, lbCount);
  await p.click('[data-page="letter"]');
  await settled();
  const after = await p.evaluate(() => ({ renders: document.querySelectorAll('.bk-render').length, stage: !!document.querySelector('.bk-stage'), old: document.querySelectorAll('.bk-old').length, look: !!document.querySelector('.pagedjs_pages .book.look-tome'), count: document.querySelector('#bkCount').textContent.trim() }));
  check('a change made meanwhile starts the layout again, and only its pages are left', after.renders === 1 && !after.stage && !after.old && after.look && await size() === '8.5in' && /^\d+ pages$/.test(after.count) && await styles() === before && !errors.length, { after, errors });
  await p.click('[data-page="a4"]');
  await settled();

  // ---- printing shows only the pages
  await p.emulateMedia({ media: 'print' });
  const hidden = await p.evaluate(() => ['.topbar', '#sidebar', '.bk-side', '.page-head'].every((s) => getComputedStyle(document.querySelector(s)).display === 'none'));
  check('printing shows only the pages', hidden);
  await p.emulateMedia({ media: 'screen' });

  // ---- one article, from its page
  await go(p, `#/w/${wid}/a/${ids['Lantern Guild']}`);
  await p.click('.article-head a[href*="/book?a="]');
  await settled();
  const one = await p.evaluate(() => ({ cover: !!document.querySelector('.pagedjs_pages .pc'), arts: document.querySelectorAll('.pagedjs_pages .pa-head').length, title: document.querySelector('.page-head h1').textContent }));
  check('an article’s PDF button makes a PDF of just that article', !one.cover && one.arts === 1 && (await text()).includes('Lantern Guild'), one);
  await go(p, `#/w/${wid}`);
  check('leaving the page removes its print styles', await p.evaluate(() => !document.querySelector('style[data-pagedjs-inserted-styles]') && !document.body.classList.contains('bk-on')));
}, { also: ['firefox', 'webkit'] });
