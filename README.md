# Startly

**English** · [简体中文](./README.zh-CN.md) · [日本語](./README.ja.md)

A calm, local-first Chrome new tab with web search, website shortcuts, bookmarks, wallpapers, and light/dark themes.

![Startly dark new tab](design/startly-search-dark.png)

## Features

- **Web search** with Google, Bing, and Baidu. Press `Enter` to search in the current tab or `⌘/Ctrl + Enter` to open a new tab.
- **Website shortcuts** with add, edit, delete, drag-and-drop ordering, keyboard ordering, and a 100-site limit.
- **Persistent icons** fetched through Chrome's favicon service, compressed, and stored locally in IndexedDB. Custom icon upload is supported.
- **Bookmark access** with a popover for the bookmarks bar, folder navigation, scoped search, live updates, and a bookmark manager shortcut. Bookmarks are read-only in Startly.
- **Chrome top-site import** for manually importing sites from the browser's original new tab page, with URL deduplication.
- **Custom backgrounds** including six bundled presets, local image upload, fit controls, and overlay strength.
- **Appearance modes** for light, dark, and system themes.
- **Local persistence** using `chrome.storage.local` for metadata and IndexedDB for icon and background blobs.

## Screenshots

| Light theme | Search engine picker |
| --- | --- |
| ![Light theme](design/startly-search-light.png) | ![Search engine picker](design/startly-search-picker.png) |

[Mobile layout](design/startly-search-mobile.png) · [Settings](design/startly-dark-settings.png) · [Shortcut editor](design/startly-edit.png)

## Requirements

- Google Chrome **135 or newer**
- Node.js **22.12 or newer** for building from source

## Install from source

```bash
npm ci
npm run build
```

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select the generated `dist/` directory.
5. Open a new tab. After changing the source, run `npm run build` again and click **Reload** on the Startly extension card.

The repository does not contain your browser shortcuts, bookmarks, icons, backgrounds, or settings. Those remain in your browser profile.

## Usage

| Action | How |
| --- | --- |
| Search the web | Enter a query and press `Enter` or click the arrow button |
| Search in a new tab | Press `⌘ + Enter` on macOS or `Ctrl + Enter` on Windows/Linux |
| Change search engine | Use the engine selector in the search bar |
| Add a website | Click **Add website** |
| Edit or delete a website | Open the card's `···` button |
| Reorder websites | Enable shortcut management and drag cards, or use the editor's move controls |
| Open bookmarks | Click the bookmark icon in the top bar |
| Open bookmarks in a new tab | Press `⌘` while clicking a bookmark |
| Import Chrome top sites | Open Settings → Original new tab → Sync default sites |
| Change theme or background | Click the settings icon in the top bar |

The bookmark popover currently displays the **Bookmarks bar** root. Use **Open bookmark manager** to access Other bookmarks and Mobile bookmarks.

## Privacy and network access

Startly has no account system, analytics, backend, remote configuration, or remote runtime code.

- Shortcut metadata, the selected search engine, theme, and background settings stay in `chrome.storage.local`.
- Icon and uploaded background images stay in IndexedDB.
- Bookmark data is read through Chrome and is not modified by Startly.
- A web query is sent only when you submit it, and only to the selected search engine.
- Website icons are obtained through Chrome's built-in `_favicon` endpoint.

## Extension permissions

| Permission | Why it is used |
| --- | --- |
| `storage` | Save shortcuts, search engine, theme, and background settings locally |
| `favicon` | Display and persist website icons |
| `topSites` | Manually import Chrome's most-visited sites |
| `bookmarks` | Display and search the bookmarks bar; Startly does not edit bookmarks |

No `tabs`, host, or unlimited-storage permissions are requested. `chrome.tabs.create()` only opens a URL and does not require the `tabs` permission.

## Development

```bash
npm run dev      # Static layout development server
npm run build    # TypeScript check and production extension build
npm run preview  # Preview the production web build
```

Full Chrome API behavior must be verified by loading `dist/` as an unpacked extension. The development server is only for static layout work.

### Project structure

```text
public/                 Manifest, icons, and bundled backgrounds
src/features/           Search, bookmarks, shortcuts, themes, and backgrounds
src/newtab/             Application entry point and composition
src/storage/            Chrome storage and IndexedDB persistence
src/shared/             Validation, image processing, and object URL helpers
src/styles/             Theme tokens and component styles
newtab.html             Extension page and native UI elements
design/                 UI prototypes and screenshots
docs/                   Design and implementation documentation
```

## Documentation

- [Design specification](docs/superpowers/specs/2026-12-23-startly-newtab-design.md)
- [Implementation plan](docs/superpowers/plans/2026-12-23-startly-newtab.md)
- [Chrome Web Store preparation](CHROMEWEBSTORE.md)
