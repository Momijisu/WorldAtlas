// Sync file formats (against the fake OneDrive): what this version writes
// (format 1, saying it reads up to 2); reading layout 2 (articles in
// Worlds/<world>/articles/<template>.json, listed in world.json), which a later
// version will write; and data from a version newer than this one reads:
// that world pauses (not merged, not written over), the person is asked to
// update, other worlds keep syncing, and it resumes, sending what waited.
const { run, check, URL } = require('./lib');
const fakeDrive = require('./fakedrive');

run('sync: formats, layout 2 and newer data', async ({ browser, errors }) => {
  const drive = fakeDrive();
  const { files, log } = drive;
  async function device() {
    const ctx = await browser.newContext();
    await ctx.route(/graph\.microsoft\.com|login\.microsoftonline\.com|dl\.example/, drive.graph);
    await ctx.addInitScript(() => {
      if (!localStorage.getItem('wa.tokens')) localStorage.setItem('wa.tokens', JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_at: Date.now() + 3e6, session_at: Date.now(), account: { name: 'Test', username: 't@x' } }));
    });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(URL);
    await p.waitForTimeout(500);
    return p;
  }
  // A save can start a sync of its own; wait until no sync is running or queued.
  const sync = async (p) => {
    await p.evaluate(async () => { const s = await import('./js/sync.js'); await s.sync(); for (let i = 0; i < 50 && s.getStatus().state === 'syncing'; i++) await new Promise((r) => setTimeout(r, 100)); await s.sync(); });
    await p.waitForTimeout(300);
  };
  const read = (path) => JSON.parse(files.get(path).body.toString());
  const write = (path, json) => files.set(path, { body: Buffer.from(JSON.stringify(json)), eTag: 'e' + drive.bump(), type: 'application/json' });
  const body = (p, title) => p.evaluate(async (t) => [...(await import('./js/store.js')).data.articles.values()].find((a) => a.title === t)?.body, title);
  const edit = (p, title, text) => p.evaluate(async ([t, x]) => { const s = await import('./js/store.js'); const a = [...s.data.articles.values()].find((y) => y.title === t); await s.save('articles', { ...a, body: x }); }, [title, text]);

  // ---- what this version writes
  const A = await device();
  await A.evaluate(async () => { const s = await import('./js/store.js'); await (await import('./js/example.js')).exampleWorld(s, { demo: false }); await s.save('worlds', { id: 'other-world', name: 'Other World' }); });
  await sync(A);
  const w1 = read('Worlds/Aerthal/world.json');
  check('world.json says format 1, and that this version reads up to 2', w1.format === 1 && w1.reads === 2 && Array.isArray(w1.articles) && w1.articles.length > 20);

  // ---- layout 2, as a later version will write it
  const toLayout2 = (edits = {}) => {
    const w = read('Worlds/Aerthal/world.json');
    const groups = {};
    for (const a of w.articles) {
      const b = edits[a.title] ? { ...a, body: edits[a.title], updatedAt: Date.now() + 1000 } : a;
      (groups[`${a.type}.json`] ||= []).push(b);
    }
    const articleFiles = {};
    for (const [f, list] of Object.entries(groups)) {
      write(`Worlds/Aerthal/articles/${f}`, { app: 'WorldAtlas', format: 2, articles: list });
      articleFiles[f] = 's' + drive.bump();
    }
    delete w.articles;
    write('Worlds/Aerthal/world.json', { ...w, format: 2, articleFiles });
    return Object.keys(groups).length;
  };
  const nFiles = toLayout2({ 'River Ost': 'EDITED BY A LATER VERSION' });
  const B = await device();
  await sync(B);
  const bCount = await B.evaluate(async () => { const s = await import('./js/store.js'); return s.articlesOf(s.worlds().find((w) => w.name === 'Aerthal').id).length; });
  check('a new device gets every article from layout 2', bCount === w1.articles.length, [bCount, w1.articles.length]);
  check('…with their latest content', (await body(B, 'River Ost')) === 'EDITED BY A LATER VERSION');
  await sync(A);
  check('a device that had the world picks up the change', (await body(A, 'River Ost')) === 'EDITED BY A LATER VERSION');
  log.length = 0;
  await sync(A);
  check('nothing changed: no article file is fetched again', !log.some((x) => x.includes('/articles/')), log.filter((x) => x.includes('/articles/')));
  // Only the article files whose stamp changed are read.
  const w2 = read('Worlds/Aerthal/world.json');
  const charFile = 'character.json';
  const chars = read(`Worlds/Aerthal/articles/${charFile}`);
  chars.articles = chars.articles.map((a) => (a.title === 'Queen Ysolde' ? { ...a, body: 'ONE FILE CHANGED', updatedAt: Date.now() + 2000 } : a));
  write(`Worlds/Aerthal/articles/${charFile}`, chars);
  write('Worlds/Aerthal/world.json', { ...w2, articleFiles: { ...w2.articleFiles, [charFile]: 's' + drive.bump() } });
  log.length = 0;
  await sync(A);
  const fetched = log.filter((x) => x.startsWith('GET') && x.includes('/articles/'));
  check('a change reads just the file whose stamp changed', (await body(A, 'Queen Ysolde')) === 'ONE FILE CHANGED' && fetched.length === 1 && fetched[0].includes(charFile), fetched);
  check('layout 2 had a file per template', nFiles > 5);

  // This version still writes layout 1 (everything in world.json), saying it reads 2.
  await edit(A, 'Lantern Guild', 'EDIT ON THIS VERSION');
  await sync(A);
  const w3 = read('Worlds/Aerthal/world.json');
  check('this version writes layout 1, with every article, so nothing is lost either way', w3.format === 1 && w3.reads === 2 && w3.articles.length === w1.articles.length
    && w3.articles.find((a) => a.title === 'Lantern Guild').body === 'EDIT ON THIS VERSION' && w3.articles.find((a) => a.title === 'Queen Ysolde').body === 'ONE FILE CHANGED');

  // ---- data from a newer version than this one reads
  const newer = { ...w3, format: 3, articles: w3.articles.map((a) => (a.title === 'River Ost' ? { ...a, body: 'FROM A FAR NEWER VERSION', updatedAt: Date.now() + 5000 } : a)) };
  write('Worlds/Aerthal/world.json', newer);
  const newerTag = files.get('Worlds/Aerthal/world.json').eTag;
  await edit(A, 'Lantern Guild', 'WRITTEN WHILE PAUSED');
  await A.evaluate(async () => { const s = await import('./js/store.js'); await s.save('worlds', { ...s.world('other-world'), description: 'still syncs' }); });
  await sync(A);
  check('newer data isn’t merged', (await body(A, 'River Ost')) === 'EDITED BY A LATER VERSION');
  check('…or written over', files.get('Worlds/Aerthal/world.json').eTag === newerTag && read('Worlds/Aerthal/world.json').format === 3);
  check('other worlds keep syncing', read('Worlds/Other World/world.json').worlds[0].description === 'still syncs');
  check('the badge says to update', /newer/.test(await A.$eval('#syncBtn', (e) => e.className)) && (await A.textContent('#syncBtn')).includes('Update to sync'));
  check('and it asks, once, what to do', (await A.textContent('#modal-root')).includes('Saved by a newer version') && (await A.textContent('#modal-root')).includes('“Aerthal”') && !!(await A.$('#modal-root [data-update]')));
  await A.click('#modal-root [data-later]');
  await sync(A);
  check('not asked again while it stays paused', !(await A.$('#modal-root .modal')));
  await A.click('#syncBtn').catch(() => {});
  await A.evaluate(() => { location.hash = '#/settings'; });
  await A.waitForTimeout(500);
  check('Settings → Sync explains, with an Update button', (await A.textContent('#syncCard')).includes('synced by a newer version') && !!(await A.$('#syncCard [data-update-app]')));

  // The device updates (here: the newer file is put back to a format it reads): syncing resumes.
  write('Worlds/Aerthal/world.json', { ...newer, format: 1 });
  await sync(A);
  check('once readable, it merges', (await body(A, 'River Ost')) === 'FROM A FAR NEWER VERSION');
  check('…and sends what waited', read('Worlds/Aerthal/world.json').articles.find((a) => a.title === 'Lantern Guild').body === 'WRITTEN WHILE PAUSED' && !/newer/.test(await A.$eval('#syncBtn', (e) => e.className)));

  // ---- a .world file from a newer version: asked the same way, nothing opened
  const C = await device();
  await C.evaluate(() => { location.hash = '#/settings'; });
  await C.waitForSelector('#openWorldFile', { state: 'attached' });
  const bytes = await C.evaluate(async () => {
    const wf = await import('./js/worldfile.js');
    const enc = (o) => new TextEncoder().encode(JSON.stringify(o));
    return [...new Uint8Array(await wf.zip([{ name: 'manifest.json', data: enc({ app: 'WorldAtlas', kind: 'world', version: 9 }) }]).arrayBuffer())];
  });
  await C.setInputFiles('#openWorldFile', { name: 'future.world', mimeType: 'application/zip', buffer: Buffer.from(bytes) });
  await C.waitForTimeout(500);
  check('a .world file from a newer version asks to update', (await C.textContent('#modal-root')).includes('This .world file was saved by a newer version') && !!(await C.$('#modal-root [data-update]')));
});
