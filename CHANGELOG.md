# What's new

## 1.81.0 · 13 December 2026

- **Hide or show every layer at once:** the map's Layers (or Key) panel has a **Hide all** button, which becomes **Show all** once everything is hidden.

## 1.80.0 · 5 December 2026

- **Put a PDF in your own order:** on the Book page, drag a template (Characters, Locations…) or an article by its grip to change where it comes in the book, or focus the grip and use the arrow keys. The order is kept with the world; "Back to A–Z" undoes it.
- **Each template starts a new page:** a new template's articles now begin on a fresh page. It's a setting under "Also include", on to start with.
- **Maps across two pages:** any map can now be spread across two facing pages, starting on a left-hand page, the two halves meeting at the fold, each with its own markers, and the key after. Choose "Across two pages" for a map in an article, or click the open-book button beside a map at the back.
- **Tidier infoboxes in PDFs:** a label no longer runs into its value ("TypeHold"), and there's no stray line above the first row or doubled under a section's name.

## 1.79.0 · 4 December 2026

- **Maps in one column of their article:** in a PDF, a map attached to an article now sits under its title in one column, its key beneath, with the article running on beside it. "Maps in their articles" on the Book page sets where they all go (in one column, across the top, or on a page of their own), and each article with a map shows the choice under its name, to set it for just that one.
- **Faster to see changes in a long book:** pages now show in the preview as they're laid out, taking the place of the old ones one by one, and a change made meanwhile starts the layout again at once instead of waiting for the old one to finish.

## 1.78.0 · 2 December 2026

- **Articles flow on through the columns:** in the Fantasy book look, articles that share pages now run on one after another through the two columns, like a game book, instead of each sitting in its own pair of columns with gaps beside short ones. A title is never left at the bottom of a column or page without its article, and a heading stays with the text under it.
- **Maps look as they do on the map page:** a PDF's maps now have the map's own markers (their shape and style, and each place's colour or icon), its regions' colours and names, and a key grouped as on the map page. A map and its key stay on one page.
- **Easier to find page numbers:** they're larger and darker, in the outer corner of each page.
- **A4 to start with:** a new PDF uses A4 pages; Letter is still one click away.

## 1.77.0 · 2 December 2026

- **A shorter contents page:** a PDF's contents now lists where each template starts (Characters, Locations, Organizations…), with the timeline and the appendix, instead of every article. Each article is still in the index at the back.
- **A map at the top of its article:** a map attached to an article now sits at the top of that article in the PDF, across both columns, with the article's two columns carrying on underneath. Under **Maps**, choose **In one column** to shrink it into one column of the article instead, or **On its own page** to put it on a page of its own after the article.

## 1.76.0 · 2 December 2026

- **Shorter articles share pages in a PDF:** articles now follow one another instead of each starting a new page, so short ones no longer leave mostly-empty pages. Give an important article a page of its own with the page button beside it in the list (it starts a new page and nothing else shares it), or tick **Every article on a page of its own**. Maps keep a page of their own unless you mark one to share.
- **Maps beside their articles:** a map attached to an article now comes right after that article in the PDF. Other maps go at the back, in the appendix.
- **An index:** the PDF ends with an index, A to Z, of every article (also under its other names) and map, with the page each starts on. Untick **Index** to leave it out.
- **See a page up close:** click a page in the Book preview to see it large. Use ← and → for the pages either side, and Esc to close.

## 1.75.0 · 1 December 2026

- **Save your world as a PDF:** **Export PDF** on the world overview opens the Book page. Choose what goes in by template, by tag or one article at a time, and leave out headings you don't want, either for one article or for every article of a template ("Plot hooks" in every character, say). The pages show beside your choices as you go. Add a cover, a contents list with page numbers, your maps with their keys, and a timeline. Pick a look: **Fantasy book** (two columns on parchment, like a game book; untick **Parchment texture** for plain pages that use less ink), **Ink-friendly**, or **As in the app**, on Letter or A4 pages. **Save PDF** opens your browser's print window: choose *Save as PDF*. Links between articles jump to their page in the PDF. What you chose is saved with the world for next time. Everything happens on your device, offline too.
- **Secrets stay out:** Secrets & GM notes are left out of every PDF unless you tick them for that PDF, so a copy for your players is safe by default.
- **One article as a PDF:** the new **PDF** button on an article saves just that article, with the same choice of headings and looks.

## 1.74.0 · 1 December 2026

- **Tidier .world files:** a world's articles are now stored in one file per template inside the `.world` file (characters in one, locations in another, and so on), not all in one big file. Other tools can read them more easily ([format guide](https://github.com/Momijisu/WorldAtlas/blob/main/docs/WORLD_FORMAT.md)). Older .world files still open as before. Each export now checks the file it made before saving it, and a file that's incomplete or damaged is refused whole, never half-opened. **Older versions of WorldAtlas can't open the new files**, so update every device before sharing one.
- **Ready for smaller sync files:** this version can read a new, split layout for synced worlds (one file per template, so an edit uploads less). It still saves in the current layout, so every device keeps reading what the others write; the new layout will be switched on in a later update.
- **Data from a newer version is left alone:** if a world was synced by a newer version of WorldAtlas than this one, this device no longer merges it or writes over it. That world pauses here (others keep syncing), the sync badge says **Update to sync**, and you're asked once whether to update. A .world file from a newer version asks the same way. Nothing on the device is lost, and changes made meanwhile sync once you've updated.
- **Article versions:** show one article in more than one state, like a character before and after an event, as tabs. In the editor, **Add a version** above the summary. Each version has its own summary, text, infobox values and pictures; infobox values you don't change come from the main version (the editor shows them greyed out, "Same as Queen: Human"). The title, relationships, tags, dates and map pins are shared, so links, family trees and maps still point at one article. On the article, the tabs sit under the title, values that differ from the main version are marked with a dot, and the main version opens first: **This version** in the editor renames, reorders, makes another version main, or deletes one.

## 1.73.1 · 25 November 2026

- **A hidden region's name stays hidden,** even when you hover over it or pick it in the key, so it isn't shown twice over the name on the map image. Hovering still outlines it, and clicking still opens its card. Hidden pins still show their name on hover.

## 1.73.0 · 25 November 2026

- **Hide a place or region on the map:** for maps whose picture already shows a name, tick **Hide on the map** when editing a pin or region. Nothing is drawn over the picture, but the place is still there: hover for its name and outline, click for its card and its article, and it stays in the key and the Places list. While editing, hidden ones show as usual, their markers ringed with a dashed line.

## 1.72.0 · 19 November 2026

- **Templates of your own.** The New article window has **New template**, and a pencil on each template to change it. A template of your own has a name, icon, **category** (where it's listed; **Other** if you don't pick one), an optional **Based on** template whose charts and writing guide it borrows (a Noble House based on Organization gets an organisation chart), a description, and its own **infobox fields** in sections. For each field you can say which relationship **fills it in**. Templates are saved with the world, so they sync and travel in .world files, and imports can name them.
- **Change the built-in templates for a world:** add, remove, rename or reorder a built-in template's infobox fields and what fills them; **Reset to the usual fields** puts them back. A renamed field keeps its values on existing articles.
- **Article outlines:** any template, built-in or your own, can start new articles with **headings and subheadings**, each with an optional **prompt**, a faint question shown while you write and never saved. Edit the outline as rows, or **as text** for anything Markdown can do. Articles written before the outline existed can add it from the editor's writing guide.
- **More infobox fields fill in from relationships:** a "Leader of" relationship now fills a town's or country's **Ruler** (and "Rules" fills an organization's **Leader**), and a person's **Affiliation** shows what they lead, deputise for or serve, not only what they're a member of.
- **Your own infobox fields fill in too,** when they're named after a relationship as it reads from that article: an empty field called **Leader of**, **Member of**, **Owned by**, **Spouse of** and so on shows the matching relationships.
- **New relationship: Deputy of / Has deputy**, for a second-in-command or sub-leader. Organisation charts show deputies in their own row between the leaders and the members, and have a **+ Deputy** button when editing; a person on the chart can be switched between Leader, Deputy and Member. Organisations get a **Deputy** infobox field, filled in from the relationship. Imports understand "deputy", "second in command", "sub-leader" and "lieutenant".

## 1.71.1 · 18 November 2026

- **Put relationships in your own order.** In the editor, drag a relationship by its grip (or focus the grip and use the arrow keys). The article lists them in that order within each kind, and its family tree and organisation chart follow it, e.g. the order of children or members. That includes relationships added on the other article.
- **Links in infobox fields:** typing `[[` in an infobox field suggests articles, as in the article text.
- **Infoboxes fill in from relationships.** An empty field that a relationship answers now shows it, linked: an organization's **Leader** and **Members**, a place's **Ruler**, an item's **Owner** and **Creator**, a technology's **Inventor**, a building's **Location**, a religion's **Deity**, and so on. It works whichever article the relationship was set on. Anything you type into the field still takes its place, and the editor shows the relationship as the empty field's placeholder.

## 1.71.0 · 18 November 2026

- **New relationship: Inventor of / Invented by.** Under Affiliation, next to Creator of / Created by. Imports understand "invented by", "inventor of", "devised by" and "designed by".

## 1.70.1 · 12 November 2026

- **Open .world on the worlds page:** beside **New world** (and **Create a world** on a first visit), for an exported world or an assistant's import with pictures.
- **Assistant imports are more forgiving:** the import JSON can have any name inside the archive (not only `import.json`), paths written with `\` work, and an archive the app can't use now says what it found in it.

## 1.70.0 · 12 November 2026

- **AI imports with pictures:** the assistant instructions (Settings → AI assistant → Copy instructions) now explain how to include pictures: the assistant packs its reply and your images into a **.world** file (`import.json` plus an `images/` folder) that you open with **Open a file**. It can set the world's cover, article pictures and banners, and add maps. See the format guide's *With pictures* section.
- **A starting view for each map:** pan and zoom to the part you want, then Map settings → **Starting view** → **Use the current view**. The map opens there, in articles too, and the fit button goes back to it. **Whole map** goes back to showing all of it.
- **Overview:** the contents grid evens out its rows (21 entries make three rows of 7, not 8, 8 and 5). The sidebar's **Overview** entry is gone: the world's name above it goes to the overview.
- **The overview as a title page:** the world's name is centred in small capitals over a ruled line, with an optional **Subtitle** (new in World settings) beneath it. The contents grid below is tighter, so more of it fits on screen.
- **Article titles in small capitals.**
- **Infobox style, per world:** World settings → **Article infoboxes**: **Boxed** (as before) or **Margin**, which drops the box for a gilt rule down its left side.
- **Map display, per map:** Map settings has a new **Display** section. **Fit the window to the map** sizes the map's window to the map's own shape, with the key or Places panel beside it instead of over it (in one column when that fits; over the map again while editing, so the map has the room); untick **Grid behind the map** for a plain background around it; **Frame** puts a gilt frame with corner ornaments round it; and **Grid over the map** lays squares or hexes over it, sized in the map's pixels. Changes preview on the map as you make them.
- **Less explanation, more room:** helper text across Settings, World settings, the editor and dialogs is cut back to what you actually need: what happens to your data, and anything you couldn't guess.

## 1.69.0 · 11 November 2026

- **Click a picture to see it large:** portraits, header images, the world cover and pictures in an article open over the page, whole and uncropped, with the article's name. Esc, a click outside or ✕ closes it; right-click it to save or copy.

## 1.68.2 · 11 November 2026

- **Tighter spacing above headings in articles.** Space above a heading no longer grows with its size, which left a large gap above `#` headings; `#` headings inside an article are also a step smaller than the article's title.

## 1.68.1 · 11 November 2026

- **The ! shows as soon as an update lands.** The app now checks for a new version shortly after opening, every ten minutes and whenever you come back to it, and shows the **!** straight away while the update downloads in the background. Before, the **!** could lag behind Settings → About by up to half an hour.

## 1.68.0 · 11 November 2026

- **Arrange the whole sidebar:** the Arrange button (on each section's heading) now covers **Chronicle** (Timeline, Calendar) and **Atlas** (Maps, Relationships) too: untick what you don't use. A section with nothing left disappears, and the overview follows.
- **Zoom the world card:** World settings has a **Zoom** slider for the card on the worlds page, alongside its own framing.
- **What's new stays readable:** after updating, Settings → About this app keeps this version's notes, folded, to read any time.
- **Fix:** **Update now** clicked before the new version had finished downloading could sit on "Updating…" and reload into the old version. It now waits for the download, then updates.

## 1.67.0 · 11 November 2026

- **Arrange the codex:** the new button beside **Codex** in the sidebar lets you choose which templates show (all, to begin with) and drag them into the order you like. The overview follows it too. It's saved with the world, so it syncs; hidden templates' articles are still in All articles and search. **Show all, usual order** puts it back.
- **Zoom and frame the world cover:** World settings has a **Zoom** slider for the cover, shown on the world's overview.

## 1.66.0 · 11 November 2026

- **Zoom and frame header images** too: the editor's header image has a **Zoom** slider like the portrait's. Drag to frame it, zoom to crop in.
- **Zoomed pictures move both ways:** a zoomed portrait or header can now be dragged up and down as well as across (before, only the direction the picture already overflowed).

## 1.65.1 · 10 November 2026

- **Portraits are always square** in the infobox, framed as you set them in the editor, even when the picture is tall or wide.

## 1.65.0 · 10 November 2026

- **Zoom and frame a portrait:** in the editor, drag the portrait to frame it and use the new **Zoom** slider to crop in. Zoomed, the infobox shows your square crop; at 100% it shows the whole picture, as before.
- **Save or copy any picture:** right-click a portrait, header image or world cover for **Save image as…**, **Copy image** and **Open image in new tab**. Saved pictures are named after their article or world.

## 1.64.1 · 10 November 2026

- Settings → Files: **Export a world** (was *Save a world*), to match **Export .world** in World settings.

## 1.64.0 · 10 November 2026

### .world files
- **Export a whole world as one file:** its articles, maps, version history and every picture, in a single **.world** file. Settings → Files → **Export a world**, or **Export .world** in World settings.
- **Open a .world file** to add the world on another device, or to share it. Opening a world you already have merges it in: newer work is kept, and an article changed in both places goes to the merge manager.
- With the installed app in Chrome or Edge, double-click a .world file to open it in WorldAtlas.
- **Settings is tidier:** a **Files** panel (save a world, back up everything, and one **Open a file** that recognises a .world, a backup or an import file) and an **AI assistant** panel for turning notes into articles.

### Sync through a folder
- **Point WorldAtlas to a folder on your PC** and use any cloud storage you like to keep it in step between your computers: **Settings → Sync → Custom folder → Choose folder**. WorldAtlas only reads and writes the folder, and never sees your cloud account.
- Merges like OneDrive sync: edits to different articles combine, and an article changed on two computers goes to the merge manager, including when the folder app has kept a "conflicted copy".
- **One Sync panel:** Settings → Sync lets you choose how to sync (OneDrive or a custom folder) and shows the setup for that one. A device uses one at a time; choosing the other offers to switch.
- Chrome and Edge on a computer. See [docs/SYNC.md](docs/SYNC.md#syncing-through-a-folder).

### Fixes
- Opening an import file or backup whose articles contain statblocks (or other ``` blocks) now reads the whole file, rather than just one block.

### Updates
- **No pop-up when an update arrives.** The **!** on Settings & sync is all you'll see; *What's new* and **Update now** are in Settings → About this app.

## 1.63.2 · 10 November 2026

- **Taller header images** on articles: up to 520px on wide screens (was 420px), so more of the picture shows.
- **Firefox:** Settings → Install the app now gives the right steps. On Android, menu → *Add app to Home screen*. On a computer, where Firefox can't install web apps, it says so, and that WorldAtlas works fully in a tab.

## 1.63.1 · 10 November 2026

- **Statblock entries are spaced apart:** each line in a section (*Multiattack*, *Bite*, *Tail*…) is its own paragraph, even without a blank line between them.
- **Rolls keep their brackets:** "(4d12 + 7)" no longer splits across two lines.
- **Empty statblock sections** (such as an unfilled *Traits*) are no longer shown.

## 1.63.0 · 10 November 2026

### Updates are yours to choose
- **Nothing updates by itself any more.** When a new version is ready, a **!** appears on **Settings & sync**, and the app keeps running as it is until you choose **Update now**.
- **See what's in it first:** a small *Update ready* window shows what's new, with **Update now** or **Later**. It won't interrupt you while you're editing; the **!** waits instead.
- **What's new** is also in Settings → About this app, as a section you can open, for as long as the update waits.

(This version still arrives the old way, by itself. From here on, updates wait for you.)

## 1.62.1 · 10 November 2026

- **Statblocks show CR at the top right**, on the same line as the name.

## 1.62.0 · 10 November 2026

### A richer example world
The example world, Aerthal, now shows off more of what WorldAtlas can do:
- **The Sinking Lift** (a quest) has callouts and a checklist of leads you can tick off.
- **The Lantern Guild** sells rumours from a table you can roll on, rarer ones less likely.
- **Mother Wick** and the **Mistfox** have statblocks; hover a link to either for their stats.
- **Queen Ysolde** goes by *The Iron Queen* too, and has a letter in her own hand.
- **Night of Lanterns** quotes the event it remembers.
- **The map** has a scale, so Measure gives distances and travel times, and numbered pins with a key.
- Aerthal uses its own header edge (Torn) and background (Spell circles).

To see it on a device that already has Aerthal, remove the example from its overview and open it again from the worlds page.

### Also
- **Checklists don't get a Roll button** (tables with tickboxes), unless they're named after a die or have a Chance column.
- **Statblocks in link previews:** hover a link to an article with a statblock (a species, a character, a monster) and the preview shows its AC, HP, speed, CR and abilities at a glance.

## 1.61.0 · 10 November 2026

### Statblocks
- **Add a statblock to any article** with the new **Statblock** button on the editor's toolbar: armour, hit points, speed, the six abilities (modifiers worked out for you), saves, skills, senses, languages, challenge, and sections such as Traits and Actions.
- **Laid out like the books:** core stats on the left, sections on the right, in the theme's colours.
- **Rolls in the text roll:** click "2d8 + 4" or "1d6 + 1" to roll it.
- It lives in the article's text (as a ```` ```statblock ```` block), so it syncs, keeps history and merges like everything else; `[[links]]` inside count as links. The example world's **Mistfox** has one. See [docs/STATBLOCKS.md](docs/STATBLOCKS.md).

### Editor
- **Hover a [[link]] while editing** (in Live view) to see the same preview as on the article, so you can check you picked the right one.

### Fixes
- **Header image preview matches the article again.** Since headers went full width, the editor's preview was cropped to the old, narrower shape, so the article showed a different part of the picture.

## 1.60.0 · 5 November 2026

- **Taller world cards** on the worlds page.
- **Frame the card separately:** in World settings, drag the picture in the *On the worlds page* card to choose what shows there, without moving the header. *Same as the header* puts it back.

## 1.59.0 · 5 November 2026

### Updates wait for you
- **No more updates in the middle of your writing.** If a new version arrives while you're editing, a small **!** appears on **Settings & sync** in the sidebar (and on the menu button on phones) instead. Finish and save, then choose **Update now** in Settings → About this app when you're ready. When you're not editing, updates still happen by themselves.

### Setting a map's scale
- **See the travel times as you type:** the scale dialog shows how long the distance takes on foot, on horseback and by ship, so you can tell straight away if it feels right.
- **Or start from a travel time:** choose *I know how long it takes*, enter something like "3 days on horseback", and it works out the distance for you.

### Timeline
- **Era names** now run the full width of the events, between two rules with small diamonds, like the page dividers.

### Sidebar
- When the sidebar is folded, the world's initial takes you to its overview, so the separate Overview icon is hidden there.

## 1.58.0 · 5 November 2026

### Settings, tidied
- **One place for each setting.** In **Settings**: light or dark, Article text and header images behind list rows (how *you* like to read). In each world's **World settings**: its background, noise and header edge (how *that world* looks).
- **Pages outside a world** (your worlds, Settings) always use the app's own gradient. A world that hasn't chosen a background uses it too.
- **Noise** is now part of each world's look, next to its background.
- **Nothing changes on screen:** a background, noise or header edge you'd set as this device's default is copied into each world that hadn't chosen its own.
- **Settings opens with About this app** (version and updates), then Install the app, then OneDrive sync.
- The world settings button in the sidebar lines up with the fold button.
- The **Torn** header edge is touched up.

## 1.57.0 · 5 November 2026

### Tables, now inside articles
- **Add a table anywhere in an article** with the new **Table** button on the editor's toolbar. A grid opens to fill in; the table is written into the article's text. Put the cursor in a table and press **Table** again to change it.
- **Roll like a printed table:** name the first column after a die (`d8`, `d20`…) and fill it with numbers or ranges (`1–2`, `3`), and **Roll** rolls that die and lands on the matching row. A **Chance** column still weights rows instead.
- **Cells work out what they hold:** a roll like `2d6` gets a dice button, `[ ]` and `[x]` become checkboxes you can tick on the page, and a column of numbers lines up and sorts by value.
- **Show a table elsewhere** by quoting its section: `![[Vael#On the road]]`.
- **The Table template is gone.** Tables made with it in 1.56 have moved into their article's text, with links, ticks and chances kept.
- Vael's road encounters in the example world are now a d8 table in the Vael article. See [docs/TABLES.md](docs/TABLES.md).

### Header images
- The **Torn** edge repeats seamlessly on wide screens.

### Fixes
- **Article text → Weight → Medium** now looks heavier than Regular (it was showing Regular).
- The **Edit** button on articles matches the other main buttons.
- The editor's header no longer covers your background with a dark block. It only gets a backing once it sticks to the top while you scroll.
- **Pictures behind list rows** use only header images. An article with just a portrait no longer shows it behind its row (it's already the row's thumbnail).

## 1.56.0 · 4 November 2026

### Tables
- **A new Table template** for anything in rows and columns: random encounters, price lists, rosters, rumours, quest checklists. A table is an article like any other, so it syncs, keeps version history, can be linked to and searched, and goes to Recently deleted if you delete it.
- **Column types:** Text, Long text, Number, Checkbox, Article, Web link, Dice and Chance.
- **Roll on a table:** the Roll button picks a random row, highlights it and rolls any dice in it. A **Chance** column makes some rows more likely than others (0 means never).
- **Dice cells** such as `2d6+1`, `d20` or `d%` roll when clicked and show each die.
- **Search and sort:** a search box narrows the rows, and clicking a column's name sorts by it.
- **Checkboxes** can be ticked straight from the article page.
- **Show a table in any article** with `![[Table name]]`, or `![[Table name|Your caption]]`. Change the table once and it updates everywhere.
- **Paste from a spreadsheet** (Excel, Google Sheets, Numbers) or **import a CSV**, and **export CSV** any time.
- **Stays connected:** Article cells count as links (the table appears under *Mentioned in*), renaming an article updates them, and search finds words in table cells.
- The example world has one to try: **Road Encounters in Vael**, shown at the bottom of the Vael article. There's a guide in [docs/TABLES.md](docs/TABLES.md).

### Header images
- **Full width:** article header images and world covers now span the whole page beside the sidebar. The title and text keep their width.
- **Header edges:** choose how the picture meets the page:
  - **Fade:** the soft gradient, as before.
  - **Torn:** a painted, ragged edge.
  - **Mist:** a bank of soft cloud.
  - **Hard cut:** a straight edge.
- **Per world and per device:** set a default in **Settings → Appearance**. Each world can follow it or choose its own in **World settings**. Both show a live preview.
- **World overview:** the overview page uses the edge too, with the world's name below its cover.

### Look and feel
- **New buttons:** a faint brass ring, a slight lift and a soft sheen on hover. Main actions are a deeper oxblood red that sits better with the gold of the dark theme. (Motion is off if your device asks for reduced motion.)
- **Tidier prompt card:** the two main actions sit side by side, with *Another*, *Already covered* and *Not for me* in a quiet row beneath.
- **Scrollbars** match the theme.

### Sidebar
- **World settings** is one click away, next to the world's name.
- **Fold the sidebar** to just its icons (on wider screens). Hover an icon to see its name. It remembers your choice.

### Reading and writing
- **Article text size and weight:** sliders in **Settings → Appearance**, with a live sample. They change what you've written in articles, and leave the rest of the app as it is. This replaces the old *Text weight* switch.
- **Read a random article** from the world overview, for when you want to wander.
- **See your world card while you set the cover:** World settings shows the card exactly as it appears on the worlds page, and updates as you move the picture.

### Backgrounds
- **Spell circles:** a new background pattern of rune rings, as faint as the others.

### Notes
- Worlds set to the 1.55 "Mist" edge show as **Torn**, the edge they were using. The new **Mist** is the cloud edge.

## 1.55.0 · 4 November 2026
- **Header edge** choice per world: Fade, Mist (a painted edge) or Hard cut.
- **Spell circles** background.
