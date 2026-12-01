// The Book page: a PDF of the world. Opening it from the world overview and from
// an article, its pages (laid out by Paged.js) with a contents list that has page
// numbers, secrets left out unless chosen (and never remembered), the Fantasy book's
// parchment texture (optional), leaving out a
// template, an article or a heading (kept with the world), links between
// articles inside the book, hidden map pins, the looks, and printing only the
// pages. Runs in Firefox and WebKit too when Playwright has them installed.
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
  check('the Book page lays out the whole world as pages', pages > 20, pages);
  check('it has a cover and a contents list', await p.$('.pagedjs_page .pc') !== null && (await text()).includes('Contents'));
  const num = await p.evaluate(() => {
    const a = [...document.querySelectorAll('.pt li a')].find((x) => x.textContent.includes('Queen Ysolde'));
    const target = document.querySelector(a.getAttribute('href'));
    return { shown: getComputedStyle(a, '::after').content, page: target?.closest('.pagedjs_page')?.dataset.pageNumber };
  });
  check('the contents list gives each article’s page number', num.page && /^counter\(target-counter-/.test(num.shown), num);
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
  const map = await p.evaluate(() => ({ drawn: document.querySelectorAll('.pagedjs_pages .pm-pin').length, key: document.querySelectorAll('.pagedjs_pages .pm-key li').length }));
  check('a hidden pin isn’t drawn on the map, but is in its key', map.drawn === 3 && map.key === 6, map);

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
