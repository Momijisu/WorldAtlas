// Article versions: one article in more than one state, e.g. a character
// before and after an event, shown as tabs.
//
// article.versions = [{ id, name, when, main: true }, { id, name, when, …content }]
// in the order they're shown. The main version (main: true, the one that opens
// first) keeps its content in the article's own keys, so everything that doesn't
// know about versions (links, previews, search results, exports) sees it. Other
// versions hold only what differs from it:
//   summary   empty: the main version's
//   body      their own text
//   fields    only the infobox values that differ (others are the main version's)
//   image, imagePos, imageZoom, banner, bannerPos, bannerZoom
//             only when the version has its own picture (null: no picture)
// An article has versions only with two or more.

export const IMAGE_KEYS = ['image', 'imagePos', 'imageZoom', 'banner', 'bannerPos', 'bannerZoom'];

export const versionsOf = (a) => (Array.isArray(a?.versions) && a.versions.length > 1 ? a.versions : null);
export const mainVersion = (a) => { const vs = versionsOf(a); return vs ? vs.find((v) => v.main) || vs[0] : null; };

// The article as a version shows it: { version, shown, differs }. shown has the
// article's keys with that version's content; differs: infobox fields it changes.
export function versionView(a, vid) {
  const vs = versionsOf(a);
  const main = mainVersion(a);
  const version = (vs && vs.find((v) => v.id === vid)) || main;
  if (!vs || version === main) return { version, shown: a, differs: new Set() };
  const shown = { ...a, summary: version.summary || a.summary, body: version.body ?? '', fields: { ...(a.fields || {}), ...(version.fields || {}) } };
  for (const pic of ['image', 'banner']) {
    if (!Object.hasOwn(version, pic)) continue;
    for (const k of [pic, pic + 'Pos', pic + 'Zoom']) shown[k] = version[k] ?? null;
  }
  const differs = new Set(Object.entries(version.fields || {}).filter(([k, v]) => String(v ?? '').trim() && v !== a.fields?.[k]).map(([k]) => k));
  return { version, shown, differs };
}

// All of an article's text, every version's, for search and backlinks.
export const versionsText = (a) => (versionsOf(a) || []).filter((v) => !v.main)
  .flatMap((v) => [v.summary, v.body, ...Object.values(v.fields || {})]).filter(Boolean).join('\n');

// A version's text with fix() applied (renaming links); returns versions, or the same array if nothing changed.
export function mapVersionsText(a, fix) {
  if (!versionsOf(a)) return a.versions;
  let changed = false;
  const out = a.versions.map((v) => {
    if (v.main) return v;
    const fields = v.fields && Object.fromEntries(Object.entries(v.fields).map(([k, x]) => [k, fix(x)]));
    const next = { ...v, summary: fix(v.summary), body: fix(v.body), ...(fields ? { fields } : {}) };
    if (JSON.stringify(next) !== JSON.stringify(v)) changed = true;
    return next;
  });
  return changed ? out : a.versions;
}
