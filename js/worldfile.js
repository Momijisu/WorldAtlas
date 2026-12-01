// .world files: one world in a single file (its articles, maps, version
// history and every picture), to keep, send to someone or open on another
// device. A .world file is a zip archive. Format 2 (written since 1.74):
//
//   manifest.json                { app: 'WorldAtlas', kind: 'world', version: 2, appVersion, name, exportedAt,
//                                  contents: { world, maps, history, articles: [paths] },
//                                  counts: { articles, maps, images }, images: [{ id, type, file }] }
//   world/world.json             { world }: the world's own record
//   world/maps.json              its maps (a list)
//   world/articles/<type>.json   its articles, one file per template (each a list)
//   world/history.json           { history }: its article versions
//   images/<id>                  its pictures and fonts
//
// Format 1 (before 1.74) had everything but the pictures in one world.json at
// the top: { worlds: [world], articles, maps }, plus history.json. Both are
// read. Format 2 has no world.json at the top on purpose: an older WorldAtlas
// then refuses the file outright ("missing world.json") instead of opening
// part of it. Every list is a plain JSON array, so nothing in it looks like an
// assistant's import file to the import-package reader either.
//
// Opening one adds the world, or, if this device already has it, merges it in
// as restoring a backup does: newer work is kept, and an article changed in
// both places goes to the merge manager. A file is checked whole before
// anything is saved: a missing or damaged part, or counts that don't add up,
// and nothing is imported. Exporting reads its own file back and checks it
// matches the world before handing it over.
import * as store from './store.js';

const enc = new TextEncoder();

// ---- zip (stored entries; reading also handles deflated ones)

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (u8) => { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function dosTime(d = new Date()) {
  return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
}

// files: [{ name, data: Uint8Array }] → Blob
export function zip(files) {
  const { time, date } = dosTime();
  const parts = [], central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true);
    h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, f.data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
    c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true);
    c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), name);
    offset += 30 + name.length + size;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/x-worldatlas-world' });
}

// Blob → Map(name → Uint8Array)
export async function unzip(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  const v = new DataView(buf.buffer);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Not a .world file (no archive found).');
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const out = new Map();
  for (let n = 0; n < count; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('This .world file is damaged.');
    const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true), extraLen = v.getUint16(p + 30, true), commentLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nameLen));
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const raw = buf.subarray(start, start + csize);
    if (!name.endsWith('/')) {
      if (method === 0) out.set(name, raw);
      else if (method === 8) out.set(name, new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()));
      else throw new Error('This .world file uses a compression WorldAtlas can’t read.');
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

export const isZip = async (blob) => { const b = new Uint8Array(await blob.slice(0, 4).arrayBuffer()); return b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4; };

// ---- worlds

const fileName = (name) => `${(String(name || 'World').replace(/[\\/:*?"<>|]+/g, '').trim() || 'World').slice(0, 80)}.world`;

export const FORMAT = 2; // the newest .world format this version writes and reads

const typeFile = (type) => `world/articles/${String(type || 'article').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'article'}.json`;

export async function exportWorld(wid) {
  const w = store.world(wid);
  if (!w) throw new Error('No such world');
  const mine = (r) => r.worldId === wid;
  const articles = [...store.data.articles.values()].filter((r) => mine(r) && !r.deleted);
  const maps = [...store.data.maps.values()].filter((r) => mine(r) && !r.deleted);
  const history = [...store.data.history.values()].filter((h) => h.worldId === wid);
  const files = [];
  const images = [];
  for (const id of store.referencedImages({ wid, demo: store.isDemo(wid) })) {
    const rec = await store.getImage(id);
    if (!rec) continue;
    files.push({ name: `images/${id}`, data: new Uint8Array(await rec.blob.arrayBuffer()) });
    images.push({ id, type: rec.type || rec.blob.type || '', file: `images/${id}` });
  }
  // Articles, one file per template (articles/character.json, …).
  const groups = new Map();
  for (const a of articles) {
    const f = typeFile(a.type);
    if (!groups.has(f)) groups.set(f, []);
    groups.get(f).push(a);
  }
  const json = (o) => enc.encode(JSON.stringify(o));
  const contents = { world: 'world/world.json', maps: 'world/maps.json', history: 'world/history.json', articles: [...groups.keys()].sort() };
  files.unshift(
    { name: 'manifest.json', data: json({ app: 'WorldAtlas', kind: 'world', version: FORMAT, appVersion: self.WA_VERSION, name: w.name, exportedAt: new Date().toISOString(),
      contents, counts: { articles: articles.length, maps: maps.length, images: images.length }, images }) },
    { name: contents.world, data: json({ world: w }) },
    { name: contents.maps, data: json(maps) },
    ...contents.articles.map((f) => ({ name: f, data: json(groups.get(f)) })),
    { name: contents.history, data: json({ history }) },
  );
  const blob = zip(files);
  // Read it back: the file must hold exactly this world.
  const back = await readWorld(blob);
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const byId = (list) => new Map(list.map((r) => [r.id, r]));
  const ba = byId(back.articles), bm = byId(back.maps);
  if (!same(back.world, w) || back.articles.length !== articles.length || back.maps.length !== maps.length
    || articles.some((a) => !same(ba.get(a.id), a)) || maps.some((m) => !same(bm.get(m.id), m))
    || back.history.length !== history.length || images.some((i) => !back.images.has(i.id))) {
    throw new Error('the file didn’t match the world when read back, so it wasn’t saved. Please try again.');
  }
  return { blob, name: fileName(w.name) };
}

// A .world file, read and checked whole: { manifest, world, articles, maps,
// history, images: Map(id → { type, data }), missingImages }. Throws (with a
// message for the person opening it) if it isn't one, is newer than this
// version can read, or is incomplete or damaged.
export async function readWorld(blob) {
  const files = await unzip(blob);
  const parse = (n) => {
    const d = files.get(n);
    if (!d) throw new Error(`This .world file is incomplete: ${n} is missing.`);
    try { return JSON.parse(new TextDecoder().decode(d)); } catch { throw new Error(`This .world file is damaged: ${n} can’t be read.`); }
  };
  const manifest = parse('manifest.json');
  if (manifest.app !== 'WorldAtlas' || manifest.kind !== 'world') throw new Error('Not a WorldAtlas .world file.');
  const version = Number(manifest.version) || 1;
  if (version > FORMAT) throw Object.assign(new Error('This .world file was made by a newer version of WorldAtlas. Update WorldAtlas (Settings → About this app), then open it again.'), { newer: true });
  let world, articles, maps, history;
  if (version === 1) {
    const body = parse('world.json');
    world = body.worlds?.[0];
    articles = body.articles || [];
    maps = body.maps || [];
    history = files.has('history.json') ? parse('history.json').history || [] : [];
  } else {
    const c = manifest.contents || {};
    world = parse(c.world || 'world/world.json').world;
    maps = parse(c.maps || 'world/maps.json');
    // The listed article files, and any others in the folder (a file is only
    // grouping; every article is read).
    const names = [...new Set([...(c.articles || []), ...[...files.keys()].filter((n) => /^world\/articles\/[^/]+\.json$/.test(n))])];
    articles = [];
    for (const n of names) {
      const list = parse(n);
      if (!Array.isArray(list)) throw new Error(`This .world file is damaged: ${n} isn’t a list of articles.`);
      articles.push(...list);
    }
    history = files.has(c.history || 'world/history.json') ? parse(c.history || 'world/history.json').history || [] : [];
    if (!Array.isArray(maps)) throw new Error('This .world file is damaged: its maps can’t be read.');
  }
  if (!world?.id) throw new Error('This .world file has no world in it.');
  const ok = (r) => r && typeof r === 'object' && typeof r.id === 'string' && r.worldId === world.id;
  if (!articles.every(ok) || !maps.every(ok)) throw new Error('This .world file is damaged: some of its articles or maps don’t belong to its world.');
  // The same article in two files: the newer copy.
  const newest = (list) => [...list.reduce((m, r) => (!m.has(r.id) || (r.updatedAt || 0) > (m.get(r.id).updatedAt || 0) ? m.set(r.id, r) : m), new Map()).values()];
  articles = newest(articles);
  maps = newest(maps);
  const counts = manifest.counts;
  if (counts && (counts.articles !== articles.length || counts.maps !== maps.length)) {
    throw new Error(`This .world file is incomplete: it should hold ${counts.articles} articles and ${counts.maps} maps, but holds ${articles.length} and ${maps.length}.`);
  }
  const images = new Map();
  let missingImages = 0;
  for (const img of manifest.images || []) {
    const data = files.get(img.file || `images/${img.id}`);
    if (data) images.set(img.id, { type: img.type, data }); else missingImages++;
  }
  return { manifest, world, articles, maps, history: Array.isArray(history) ? history : [], images, missingImages };
}

// Adds (or merges in) the world in a .world file. Returns { wid, name, added, clashes, missingImages }.
export async function importWorld(blob) {
  // Everything is read and checked before anything is saved.
  const { world, articles, maps, history, images, missingImages } = await readWorld(blob);
  // An example world, once exported and opened, is the user's own.
  delete world.demo;
  const have = new Set(await store.imageIds());
  for (const [id, img] of images) {
    if (!have.has(id)) await store.putImage({ id, type: img.type, blob: new Blob([img.data], { type: img.type }), uploaded: false });
  }
  const existed = !!store.world(world.id);
  const flagged = () => [...store.data.articles.values()].filter((a) => a.conflict && !a.deleted).length;
  const before = flagged();
  const wasDemo = store.isDemo(world.id);
  if (wasDemo) await store.keepDemo(world.id);
  await store.mergeRecords({ worlds: [world], articles, maps }, { history });
  await store.mergeHistory(history);
  await store.saveMeta({ localRev: store.meta.localRev + 1 });
  store.notify({ local: true, store: 'worlds' });
  return { wid: world.id, name: world.name, added: !existed, clashes: flagged() - before, missingImages };
}
