// The .world format (2: articles split into one file per template) must never
// break a .world file, either way round:
// - this version writes format 2, reads it back whole, and still opens format 1
//   files, including ones made by release 1.73.1's own code;
// - release 1.73.1's code (an older WorldAtlas) refuses a format 2 file
//   outright, changing nothing, rather than opening part of it;
// - an incomplete, damaged or newer file is refused before anything is saved.
// The older code is release 1.73.1's (the last to write format 1), straight from git.
const { execSync } = require('child_process');
const { run, check, openExample } = require('./lib');

const OLD_RELEASE = '350c94a'; // Release 1.73.1
const OLD = (file) => execSync(`git show ${OLD_RELEASE}:js/${file}`, { cwd: __dirname + '/..' }).toString()
  .replace(/from '\.\/([^']+)'/g, "from '/js/$1'"); // its own imports resolve to this copy's modules

run('world files: format 2, and compatibility with format 1 and older versions', async ({ browser, errors }) => {
  const device = async () => {
    const ctx = await browser.newContext();
    await ctx.route('**/__old/*.js', (r) => r.fulfill({ contentType: 'text/javascript', body: OLD(r.request().url().split('/__old/')[1]) }));
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    return p;
  };
  const counts = (p) => p.evaluate(async () => { const s = await import('./js/store.js'); return { worlds: s.worlds().length, articles: s.data.articles.size, maps: s.data.maps.size, images: (await s.imageIds()).length }; });
  const records = (p, wid) => p.evaluate(async (w) => {
    const s = await import('./js/store.js');
    const pick = (list) => Object.fromEntries(list.map((r) => [r.id, JSON.stringify(s.contentOf ? { ...r } : r)]));
    return { articles: pick(s.articlesOf(w)), maps: pick(s.mapsOf(w)), world: s.world(w).name, images: (await s.imageIds()).length };
  }, wid);

  // ---- device A: export the example world (format 2) and, with release 1.73.1's code, format 1
  const a = await device();
  const wid = await openExample(a);
  await a.evaluate(async (w) => { // something in a custom template, too
    const s = await import('./js/store.js');
    await s.save('worlds', { ...s.world(w), templates: { 'c-house01': { custom: true, label: 'Noble House', plural: 'Noble Houses', icon: 'crown', sections: [{ name: 'Overview', fields: ['Seat'] }] } } });
    await s.save('articles', s.newArticle(w, 'c-house01', { title: 'House Ardent', body: 'An old house.' }));
  }, wid);
  const src = await records(a, wid);
  const made = await a.evaluate(async (w) => {
    const wf = await import('./js/worldfile.js');
    const { blob } = await wf.exportWorld(w);
    const files = await wf.unzip(blob);
    const J = (n) => JSON.parse(new TextDecoder().decode(files.get(n)));
    const m = J('manifest.json');
    const groups = m.contents.articles.map((n) => [n, J(n).map((x) => x.type)]);
    const old = await (await import('/__old/worldfile.js')).exportWorld(w);
    return { v2: [...new Uint8Array(await blob.arrayBuffer())], v1: [...new Uint8Array(await old.blob.arrayBuffer())], names: [...files.keys()], m, groups };
  }, wid);
  check('format 2: the manifest says so, with its contents and counts', made.m.version === 2 && made.m.counts.articles === Object.keys(src.articles).length && made.m.counts.maps === Object.keys(src.maps).length && made.m.contents.world === 'world/world.json');
  check('no world.json at the top (so older versions refuse it)', !made.names.includes('world.json') && made.names.includes('world/world.json') && made.names.includes('world/maps.json'));
  check('articles are in one file per template', made.groups.length > 5 && made.groups.every(([n, types]) => types.length && types.every((t) => n === `world/articles/${t}.json`)), made.groups.map(([n, t]) => `${n}:${t.length}`));
  check('including a template of your own', made.groups.some(([n]) => n === 'world/articles/c-house01.json'));

  // ---- device B: release 1.73.1's code meets a format 2 file
  const b = await device();
  await openExample(b);
  const bBefore = await counts(b);
  const oldOpen = await b.evaluate(async (bytes) => {
    const blob = new Blob([new Uint8Array(bytes)]);
    let error = null;
    try { await (await import('/__old/worldfile.js')).importWorld(blob); } catch (e) { error = e.message; }
    const files = await (await import('./js/worldfile.js')).unzip(blob);
    const pkg = (await import('/__old/importer.js')).importFromPackage(files);
    return { error, pkg };
  }, made.v2);
  check('an older WorldAtlas refuses a format 2 file outright', /missing world\.json/.test(oldOpen.error || ''), oldOpen.error);
  check('…and doesn’t take it for an assistant’s import package', oldOpen.pkg === null);
  check('…having changed nothing', JSON.stringify(await counts(b)) === JSON.stringify(bBefore), [await counts(b), bBefore]);

  // ---- device C: this version opens both, and gets exactly the world
  for (const [label, bytes] of [['format 2', made.v2], ['format 1 (made by 1.73.1)', made.v1]]) {
    const c = await device();
    await c.goto((process.env.WA_URL || 'http://localhost:8766/') + '#/');
    await c.waitForSelector('#view');
    const r = await c.evaluate(async (bytes) => (await import('./js/worldfile.js')).importWorld(new Blob([new Uint8Array(bytes)])), bytes);
    const got = await records(c, r.wid);
    const same = (x, y) => Object.keys(x).length === Object.keys(y).length && Object.entries(x).every(([k, v]) => y[k] === v);
    check(`${label} opens with every article exactly as it was`, same(src.articles, got.articles), [Object.keys(src.articles).length, Object.keys(got.articles).length]);
    check(`${label}: every map and picture`, same(src.maps, got.maps) && got.images >= 4 && r.missingImages === 0, [got.images, r.missingImages]);
  }

  // ---- damaged files are refused before anything is saved
  const d = await device();
  await openExample(d);
  const dBefore = await counts(d);
  const refusals = await d.evaluate(async (bytes) => {
    const wf = await import('./js/worldfile.js');
    const files = await wf.unzip(new Blob([new Uint8Array(bytes)]));
    const rebuild = (change) => { const m = new Map(files); change(m); return wf.zip([...m].map(([name, data]) => ({ name, data }))); };
    const enc = (o) => new TextEncoder().encode(JSON.stringify(o));
    const man = JSON.parse(new TextDecoder().decode(files.get('manifest.json')));
    const one = man.contents.articles[0];
    const cases = {
      'an article file missing': rebuild((m) => m.delete(one)),
      'an article file cut short': rebuild((m) => m.set(one, m.get(one).slice(0, 40))),
      'an article dropped from a file': rebuild((m) => m.set(one, enc(JSON.parse(new TextDecoder().decode(m.get(one))).slice(1)))),
      'its maps unreadable': rebuild((m) => m.set('world/maps.json', new TextEncoder().encode('{nope'))),
      'made by a newer version': rebuild((m) => m.set('manifest.json', enc({ ...man, version: 99 }))),
    };
    const out = {};
    for (const [k, blob] of Object.entries(cases)) {
      try { await wf.importWorld(blob); out[k] = 'opened'; } catch (e) { out[k] = e.message; }
    }
    return out;
  }, made.v2);
  check('an incomplete file is refused', /incomplete/.test(refusals['an article file missing']) && /incomplete/.test(refusals['an article dropped from a file']), refusals);
  check('a damaged file is refused', /damaged/.test(refusals['an article file cut short']) && /damaged/.test(refusals['its maps unreadable']), refusals);
  check('a file from a newer version is refused, saying to update', /newer version/.test(refusals['made by a newer version']), refusals);
  check('nothing was saved from any of them', JSON.stringify(await counts(d)) === JSON.stringify(dBefore), [await counts(d), dBefore]);
});
