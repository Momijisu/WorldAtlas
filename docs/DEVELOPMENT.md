# Development

WorldAtlas is plain HTML, CSS and JavaScript (ES modules): no framework and no build step. Edit a file, reload the page.

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```

## Project layout

```
index.html            app shell
css/app.css           design system and both themes
css/features.css      timeline, calendar, history, prompts, import
css/maps.css          maps
css/graph.css         family trees, organisation charts and the relationship web
css/book.css          the Book page (PDF export), and printing only its pages
css/print/*.css       a book's pages: base.css, and one sheet per look (tome, ink, app)
js/app.js             boot, routing, top bar, sidebar
js/views/*.js         one module per screen
js/store.js           data, version history, conflict merge
js/sync.js            sync: the shared logic, and the OneDrive provider
js/syncfolder.js      folder sync provider (a folder another app keeps in step)
js/auth.js            Microsoft sign-in (auth code + PKCE)
js/calendar.js        calendar maths and date formatting
js/relations.js       relationship types and family links
js/duplicates.js      finding and merging duplicate articles
js/statblocks.js      statblocks in the text: parsing, layout, rolls, the statblock form
js/tables.js          tables in the text: reading tools, dice, rolling, CSV, the table editor
js/edges.js           header image edges (fade, torn, mist, hard cut)
js/picker.js          type-to-search article fields
js/prompts.js         writing prompts
js/guidance.js        writing guide questions
js/backgrounds.js     background patterns and wallpaper
js/templates.js       article templates, their infobox sections, and a world's own templates and outlines
js/views/tpleditor.js the template editor (from the New article window)
js/importer.js        import/export format (text, for AI assistants)
js/worldfile.js       .world files: a whole world in one zip archive
js/book.js            books (PDF export): what goes in, its looks, and building its pages
js/views/book.js      the Book page: choosing, previewing (Paged.js) and saving as PDF
js/mapview.js         map pan/zoom, pins, regions and measuring
js/markdown.js        Markdown, [[links]], excerpts and callouts
js/preview.js         hover previews for article links
js/scripts.js         handwriting and world fonts (:::Name blocks, {{Name|text}})
js/contextmenu.js     the right-click menu
js/lightbox.js        clicking a picture to see it large
js/icons.js           Phosphor icons (MIT)
js/config.js          Microsoft client ID (see docs/SYNC.md)
js/version.js         app version
js/updates.js         what's new in a waiting update, and the Update ready window
sw.js                 service worker (offline cache)
fonts/                Cormorant Garamond, Alegreya, Alegreya Sans, Cedarville Cursive, Kalam (OFL)
vendor/               marked, DOMPurify, Paged.js 0.4.3 (paged.min.js, MIT), live-editor.js (CodeMirror 6, MIT; rebuild with tools/live-editor/build.sh)
tests/                browser tests
```

### Writing a book's print styles

Paged.js (which lays out a book's pages) reads `css/print/*.css` itself. Some selectors don't survive it: it rejects `:is()`, and it rewrites any selector with `+` (an element right after another) as a bare attribute selector, which loses to most other rules. Mark such elements with a class in `js/book.js` instead (as the infobox's `.top` rows are). Paged.js does a calc() with page margins, so write a zero margin with a unit (`0mm`).

## Tests

`tests/run.sh` runs the browser tests. It needs Node with Playwright and Chromium, and serves the app on port 8766 if nothing is running there already.

`tests/run.sh maps` runs only the tests whose names contain "maps". A failing test exits non-zero and names what broke.

The tests run in Chromium. The `book` test (PDF export) also runs in Firefox and WebKit when Playwright has them (`npx playwright install firefox webkit`), and says it skipped them when it doesn't.

What they cover:
- every main page opening (`smoke`);
- OneDrive sync end to end against a fake drive (`sync`): migration, a second device, merging, rename, delete, old-version files, throttling, retries, and one stuck world not blocking the others;
- folder sync through a synced folder: a second device, merging, conflicted copies, pictures, renaming (`folder-sync`);
- the offline cache and updates: a new version waits for the user, with its notes (`offline`);
- backup files between devices, with clashes sent to the merge manager (`backup`);
- articles: links, excerpts and prompts (`articles`), callouts and aliases (`callouts-aliases`);
- the editor: its toolbar and link previews while editing (`editor`), headings written without a space (`headings`), the article pickers (`picker`);
- finding and merging duplicates (`duplicates`);
- maps: the map key (`maps-key`), region shapes and names (`maps-regions`), panning and place names (`maps-input`), marker styles (`markers`), measuring distances, setting the scale from a distance or a travel time, and the scale bar (`maps-measure`);
- family trees and organisation charts (`trees`);
- tables in an article's text: the Table button, pasting, search, sort, rolling by die and chance, dice, checkboxes, quoting, 1.56 tables (`tables`);
- app-wide and per-world appearance, and moving old device defaults into worlds (`appearance`);
- statblocks: drawing, modifiers and saves, rolls, the Statblock button (`statblocks`);
- .world files: exporting, opening on another device, merging with clashes (`worldfile`);
- pictures: zooming a portrait or header, saving or copying one, and opening one large (`images`);
- arranging the codex, and the world cover's zoom (`codex`);
- the world overview's title and subtitle, and the article infobox style (`overview`);
- map display: fitting the window, the grid behind and over the map, the frame, the key beside a fitted map, and the starting view (`maps-display`);
- relationships: their order (`relations-order`), Inventor of (`relations-invented`), deputies on organisation charts (`relations-deputy`), and infobox fields filled from them (`infobox-relations`);
- templates of your own, changes to built-in ones, and outlines (`templates-custom`);
- an assistant's import with pictures, opened as a .world file (`import-package`);
- PDF export: the Book page, contents page numbers, secrets left out, leaving out templates, articles and headings, links, hidden pins, the book's order (dragging templates and articles), each template on a new page, maps in their articles (in a column, across the top or on their own page) and across two facing pages, infobox rows, looks and page sizes, pages shown as they're laid out and a change stopping the layout under way, printing only the pages (`book`);
- the right-click menu (`contextmenu`).

The tests draw their own test map (`tests/lib.js`).

## Branches

Work happens on `staging`; `main` is what's live, and only moves when a release is made. See [CONTRIBUTING.md](../CONTRIBUTING.md).

## Releasing

1. Run `tests/run.sh`.
2. Bump `WA_VERSION` (and `WA_BUILD`) in `js/version.js`, and add a `## x.y.z` section at the top of `CHANGELOG.md`: installed apps show it as *What's new* when they offer the update, which waits until the user chooses it.
3. When adding or removing files, update `SHELL` in `sw.js` so they're available offline.

`.github/workflows/pages.yml` publishes every push to `main` to GitHub Pages.
