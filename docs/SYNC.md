# Syncing between devices

Sync is optional. It keeps the same worlds on all your devices, through either:

- **OneDrive:** a private folder in your own OneDrive. Works on phones, tablets and computers.
- **Custom folder:** point WorldAtlas to a folder on your computer, and use any cloud storage you like to keep it in step across your computers. See [Syncing through a folder](#syncing-through-a-folder).

WorldAtlas has no server of its own. A device uses one or the other.

## Using the online version

On https://momijisu.github.io/WorldAtlas/ there's nothing to set up. Go to **Settings → Sync**, choose **OneDrive**, then **Connect OneDrive** and sign in with your Microsoft account.

On iPhone and iPad, connect from inside the installed app. iOS keeps an installed app's storage separate from the browser's.

## Setting up sync for your own copy

Microsoft only lets a web app sign in from addresses it has registered, so a copy you run or host yourself needs its own (free) app registration. This is a one-time setup.

1. Sign in at https://entra.microsoft.com with the Microsoft account whose OneDrive you'll use. If it won't accept a personal account, create a free Azure account first (it asks for a card to verify you, but doesn't charge).
2. Go to **App registrations → New registration**:
   - **Supported account types:** *Accounts in any organizational directory and personal Microsoft accounts*
   - **Redirect URI:** choose **Single-page application** and enter your copy's address, ending in `/`. For example `https://<your-name>.github.io/WorldAtlas/`, or `http://localhost:8000/` for a copy on your own computer. Settings shows the exact address, with a Copy button.
3. Copy the **Application (client) ID** from the registration's overview page. Then either:
   - paste it into `js/config.js` (`CLIENT_ID`) so every device uses it, or
   - leave `js/config.js` empty and paste the ID into **Settings → Sync → OneDrive** on each device.
4. In the app, choose **Connect OneDrive**.

You can add more redirect addresses to the same registration later, for example your hosted copy and `http://localhost:8000/`.

### Permissions

WorldAtlas asks for:
- `Files.ReadWrite.AppFolder`, which reaches only `OneDrive/Apps/WorldAtlas`;
- `User.Read`, to show your name.

It can't see anything else in your OneDrive.

## How syncing works

Each device keeps a full copy of your worlds in the browser (IndexedDB), so everything works offline. Sync runs:
- shortly after each edit;
- when the app is opened or comes back online;
- every two minutes.

- **Merging:** edits to different articles merge on their own. If the same article changes on two devices before they sync, both versions are kept and the article is flagged, so you can choose what to keep.
- **Renaming:** renaming a world renames its folder.
- **Deleting:** deleting a world removes it on your other devices too.
- **Sharing:** to share a world with someone, share its folder from OneDrive.

### What's in the OneDrive folder

```
Apps/WorldAtlas/
  Worlds/<world name>/world.json     the world, its articles and maps
  Worlds/<world name>/history.json   its article versions
  Worlds/<world name>/images/        its pictures and fonts
  deleted.json                       worlds you've deleted, so other devices remove them too
  Legacy/                            files from an older layout, moved aside
```

### Formats and older or newer versions

Every file WorldAtlas writes says which layout it's in (`"format": 1`, the layout above) and the newest layout the version that wrote it can read (`"reads": 2`).

- **Layout 2** is coming in a later version: each world's articles move into `Worlds/<world name>/articles/<template>.json` (characters in one file, locations in another…), listed in `world.json`, so a change uploads only the files it touches. WorldAtlas 1.74 already reads layout 2, but still writes layout 1, so every device can read what every other writes. Layout 2 will only be switched on once devices have had time to update.
- **Data from a newer version:** if a world's synced files are in a layout newer than this version can read, this device leaves them alone: it doesn't merge them or write over them, and that world stops syncing here (other worlds carry on). It says so on the sync badge and in Settings, and asks once whether to update. Your copy on the device is kept; after updating, everything syncs as usual, including changes made meanwhile.
- Versions before 1.74 don't check formats, which is why a new layout is only written once they've had time to update.

### Staying signed in

Microsoft limits a browser sign-in to 24 hours. WorldAtlas renews it in the background before then, so nothing interrupts you.

Browsers that block third-party sign-in cookies, such as Safari, can't renew this way. There the sync badge shows **Reconnect**, and one tap signs you back in.

## Syncing through a folder

Use any folder that another app keeps in step between your computers. WorldAtlas reads and writes the files; that app carries them. WorldAtlas never sees your account with it.

1. Inside a folder your cloud storage keeps in step, make a folder called `WorldAtlas`.
2. In WorldAtlas, go to **Settings → Sync**, choose **Custom folder**, then **Choose folder** and pick it. Allow WorldAtlas to view and edit files there.
3. Do the same on your other computers, choosing the same folder.

The folder gets the same layout as OneDrive: `Worlds/<world name>/world.json`, `history.json` and `images/`, plus `deleted.json`.

- **Where it works:** Chrome and Edge on a computer. Other browsers and phones don't let web pages use folders on disk, so use OneDrive or backup files there.
- **When it syncs:** as with OneDrive, after each edit, when the app opens and every two minutes. How soon a change reaches another computer depends on the app syncing the folder.
- **Permission:** after the browser restarts it may ask again before WorldAtlas can use the folder. The sync badge shows **Reconnect**; click it, or *Allow access* in Settings. Chrome and Edge can remember the choice ("Allow on every visit").
- **Clashes:** if two computers save before the folder app has synced, it may keep a copy such as `world (conflicted copy).json`. WorldAtlas merges such copies in and removes them. An article changed on both goes to the merge manager, so nothing is lost.
- **One at a time:** a device syncs with OneDrive or a folder. Choosing the other in Settings → Sync offers to switch.
