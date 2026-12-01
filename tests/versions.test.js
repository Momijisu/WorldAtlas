// Article versions: one article before and after an event, as tabs. Adding one
// in the editor, editing each (infobox values inherited unless changed),
// switching without losing edits, saving, reading each on the article page,
// links in a version (backlinks, renames), making another version the main
// one, deleting back to a plain article, and restoring from history.
const { run, check, openExample, go, store } = require('./lib');

run('articles: versions (before and after an event)', async ({ newPage }) => {
  const p = await newPage();
  const wid = await openExample(p);
  const id = await store(p, (s, w) => s.byTitle(w, 'Queen Ysolde').id, wid);
  const art = () => store(p, (s, i) => s.article(i), id);
  const before = await art();
  const save = async () => { await p.click('.editor .page-head .btn.primary'); await p.waitForTimeout(900); };
  const field = (name) => p.evaluate((n) => { const dt = [...document.querySelectorAll('.infobox dt')].find((x) => x.textContent === n); const dd = dt?.nextElementSibling; return dd ? { text: dd.textContent.trim(), diff: dd.classList.contains('ver-diff') } : null; }, name);
  await p.evaluate(() => localStorage.setItem('wa.editMode', 'markdown'));

  // ---- add a version in the editor
  await go(p, `#/w/${wid}/a/${id}/edit`, 900);
  check('an article without versions offers to add one', (await p.textContent('#verBar')).includes('Add a version'));
  await p.click('#verBar [data-ver-add]');
  await p.waitForSelector('#verF');
  await p.fill('#verF [name="mainName"]', 'Queen');
  await p.fill('#verF [name="mainWhen"]', 'From 1028');
  await p.fill('#verF [name="name"]', 'Princess');
  await p.fill('#verF [name="when"]', '1009 – 1028');
  await p.click('#verF .btn.primary');
  await p.waitForTimeout(300);
  const tabs = () => p.$$eval('#verBar [data-ver]', (l) => l.map((b) => [b.textContent.replace(/\s+/g, ' ').trim(), b.classList.contains('on')]));
  const t2 = await tabs();
  check('two tabs, the new one open, with when they apply', t2.length === 2 && t2[0][0].startsWith('Queen') && t2[0][0].endsWith('From 1028') && !t2[0][1] && t2[1][0].startsWith('Princess') && t2[1][1], t2);
  check('it starts as a copy of the text', (await p.inputValue('textarea[name="body"]')) === before.body);
  check('its summary is empty, showing what it inherits', (await p.inputValue('textarea[name="summary"]')) === '' && (await p.getAttribute('textarea[name="summary"]', 'placeholder')).startsWith('Same as Queen'));
  check('its infobox fields show the main version’s values as hints', (await p.inputValue('#fv-Age')) === '' && (await p.getAttribute('#fv-Age', 'placeholder')) === 'Same as Queen: 34');

  // Edit the Princess version.
  await p.fill('textarea[name="summary"]', 'The quiet second child of King Aldric.');
  await p.fill('textarea[name="body"]', 'Bookish and quick to laugh. She writes to [[Mother Wick]] in secret.\n\n## Ambitions\nTo sail the Drowned Sea.\n\n## Letters\nTo Corin, every week.');
  await p.fill('#fv-Age', '18');
  await p.fill('#fv-Occupation', 'Princess of Vael');
  // Switch to Queen and back: nothing lost, nothing mixed.
  await p.click('#verBar [data-ver]:first-child');
  await p.waitForTimeout(200);
  check('the main version shows its own text and values', (await p.inputValue('textarea[name="body"]')) === before.body && (await p.inputValue('#fv-Age')) === '34');
  await p.click('#verBar [data-ver]:nth-child(2)');
  await p.waitForTimeout(200);
  check('switching back keeps the unsaved edits', (await p.inputValue('textarea[name="body"]')).startsWith('Bookish') && (await p.inputValue('#fv-Age')) === '18');
  await save();

  const a1 = await art();
  const [mainV, princess] = a1.versions || [];
  check('saved: the main version’s content stays in the article', a1.body === before.body && a1.fields.Age === '34' && a1.summary === before.summary);
  check('the versions are listed in order, the first main', mainV?.main === true && mainV.name === 'Queen' && mainV.when === 'From 1028' && !('body' in mainV), mainV);
  check('the other keeps only what differs', princess?.name === 'Princess' && princess.body.startsWith('Bookish') && princess.summary === 'The quiet second child of King Aldric.'
    && JSON.stringify(princess.fields) === JSON.stringify({ Age: '18', Occupation: 'Princess of Vael' }) && !('image' in princess), princess);
  check('saving lands on the version being edited', (await p.evaluate(() => location.hash)).endsWith(`?v=${princess.id}`));

  // ---- the article page
  await p.waitForSelector('.ver-bar');
  check('the article shows its versions as tabs, this one current', (await p.$$eval('.ver-tab', (l) => l.map((x) => [x.querySelector('b').firstChild.textContent, x.classList.contains('on')]))).join() === 'Queen,false,Princess,true');
  check('with this version’s summary and text', (await p.textContent('.lead')) === 'The quiet second child of King Aldric.' && (await p.textContent('.article-main > .prose')).includes('Bookish'));
  const age = await field('Age');
  check('its changed values are marked', age?.text === '18' && age.diff && !(await field('Eyes')).diff, [age, await field('Eyes')]);
  check('unchanged values come from the main version', (await field('Eyes'))?.text === 'Grey');
  check('the contents follow the version', (await p.textContent('#toc')).includes('Ambitions') && !(await p.textContent('#toc')).includes('Fears'));
  check('Edit opens this version', (await p.getAttribute('.article-head a.btn.primary', 'href')).endsWith(`?v=${princess.id}`));
  await p.click('.ver-tab:first-of-type');
  await p.waitForTimeout(500);
  check('the main version reads as before', (await field('Age'))?.text === '34' && !(await p.textContent('.article-main > .prose')).includes('Bookish'));

  // Links in a version count: backlinks, and renames.
  const wick = await store(p, (s, w) => s.byTitle(w, 'Mother Wick').id, wid);
  const backs = await store(p, (s, i) => s.backlinks(s.article(i)).map((a) => a.title), wick);
  check('a link in a version makes a backlink', backs.includes('Queen Ysolde'), backs);
  await store(p, (s, [w]) => s.renameReferences(w, 'Mother Wick', 'Mother Wicke'), [wid]);
  check('renaming an article updates links in versions', (await art()).versions[1].body.includes('[[Mother Wicke]]'));

  // ---- make Princess the main version
  await go(p, `#/w/${wid}/a/${id}/edit?v=${princess.id}`, 900);
  check('the editor opens on the version asked for', (await p.$eval('#verBar .vt.on', (b) => b.dataset.ver)) === princess.id);
  await p.click('#verBar [data-ver-set]');
  await p.waitForSelector('#verS');
  await p.check('#verS [name="main"]');
  await p.click('#verS .btn.primary');
  await p.waitForTimeout(300);
  await save();
  const a2 = await art();
  const q2 = a2.versions.find((v) => v.name === 'Queen');
  check('the new main version’s content moves into the article', a2.body.startsWith('Bookish') && a2.fields.Age === '18' && a2.versions.find((v) => v.main).name === 'Princess');
  check('the old main keeps its own, as differences', q2.body === before.body && q2.fields.Age === '34' && q2.fields.Occupation === 'Queen of Vael' && !q2.fields.Eyes, q2);

  // ---- delete a version: back to a plain article
  await go(p, `#/w/${wid}/a/${id}/edit`, 900);
  await p.click('#verBar [data-ver]:has-text("Queen")');
  await p.waitForTimeout(200);
  await p.click('#verBar [data-ver-set]');
  await p.waitForSelector('#verS');
  await p.click('#verS [data-del]');
  await p.click('#modal-root .btn.danger.solid');
  await p.waitForTimeout(400);
  check('with one left, the version bar goes', (await p.textContent('#verBar')).includes('Add a version'));
  await save();
  const a3 = await art();
  check('the article has no versions, and keeps the main one’s content', !a3.versions && a3.body.startsWith('Bookish'), [a3.versions, a3.body.slice(0, 40)]);

  // ---- history: restoring a save from before versions removes them
  await store(p, async (s, i) => { const a = s.article(i); await s.save('articles', { ...a, versions: [{ id: 'm', name: 'A', main: true }, { id: 'b', name: 'B', body: 'x' }] }); }, id);
  const old = await store(p, (s, i) => s.historyOf(i).find((h) => !h.snapshot.versions && h.snapshot.body === s.article(i).body), id);
  await store(p, async (s, h) => s.restoreVersion(h), old);
  check('restoring a save from before versions takes them away', !(await art()).versions);
});
