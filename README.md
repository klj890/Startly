# Startly

**English** · [简体中文](./README.zh-CN.md) · [日本語](./README.ja.md)

A calm, local-first Chrome new tab with web search, website shortcuts, bookmarks, wallpapers, and light/dark themes.

![Startly dark new tab](design/startly-search-dark.png)

## Features

- **Web search** with Google, Bing, and Baidu. Press `Enter` to search in the current tab or `⌘/Ctrl + Enter` to open a new tab.
- **Local search history** enabled by default with up to 10 recent queries stored in `chrome.storage.local`, deduplicated, synced across Startly tabs, with per-item delete and clear-all. Disabling **保存最近搜索** (Save recent searches) stops new entries without deleting existing ones. Incognito contexts never persist history.
- **Optional Google search suggestions** disabled by default. Enabling **联网搜索建议** (Search suggestions online) requests the optional host permission `https://suggestqueries.google.com/*` and sends in-progress input to Google before you submit. It only runs with the Google engine (never in incognito), and turning it off cancels pending requests, clears the memory cache, and removes the permission.
- **Quick-add favorites**: Click the toolbar Startly icon or press `Alt+Shift+S` (customizable at `chrome://extensions/shortcuts` if it conflicts with another shortcut) to open a compact popup that appends the current page to the end of your New Tab shortcuts, automatically captures and updates its local favicon, and syncs live to open New Tab pages. Existing favorites can be renamed (preserving any custom or cached icon unless you click **更新图标**), have their icon refreshed, or be removed.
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
| Open the history/suggestion list | Focus the search box (empty input shows local history only) |
| Move through suggestions or history | Press `ArrowDown` / `ArrowUp` (wraps around; works outside IME composition) |
| Run a highlighted item | Press `Enter` (`⌘/Ctrl + Enter` opens it in a new tab) |
| Delete one history item | Click its remove button, or highlight it and press `Delete` |
| Clear all recent searches | Click **全部清除** in the list or **Settings → 搜索 → 清除最近搜索** |
| Close the list without searching | Press `Esc` (keeps input text and focus) or `Tab` (closes list and moves focus) |
| Toggle search history or online suggestions | Open **Settings → 搜索** (**保存最近搜索** / **联网搜索建议**) |
| Quick-add current page | Click the Startly toolbar icon or press `Alt+Shift+S` (editable at `chrome://extensions/shortcuts`), confirm the title, and press `Enter` |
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

- Shortcut metadata, the selected search engine, theme, search settings, and background settings stay in `chrome.storage.local`, together with up to 10 recent search queries (`startly.search-history`) when history is enabled.
- Icon and uploaded background images stay in IndexedDB.
- Bookmark data is read through Chrome and is not modified by Startly.
- By default (online suggestions off), a web query is sent only when you submit it, and only to the selected search engine.
- If you explicitly turn on **联网搜索建议** (Search suggestions online) and grant permission, your input text is sent to `https://suggestqueries.google.com/complete/search` **before** you submit the search (for inputs of at least 2 non-space characters, 300 ms debounce). Requests omit cookies, send no `Referer`, and do not use remote scripts or API keys.
- Online suggestions never sync your Google account search history, and clearing recent searches in Startly deletes only Startly's local records — it does not clear Chrome browser history or activity saved in your Google account.
- Turning online suggestions off cancels in-flight requests, clears the suggestion memory cache, and removes the optional host permission. Incognito windows neither read/write persistent history nor send suggestion requests.
- Website icons are obtained through Chrome's built-in `_favicon` endpoint.

## Extension permissions

| Permission | Why it is used |
| --- | --- |
| `storage` | Save shortcuts, search engine, theme, search settings, local search history, and background settings locally |
| `favicon` | Display and persist website icons |
| `topSites` | Manually import Chrome's most-visited sites |
| `bookmarks` | Display and search the bookmarks bar; Startly does not edit bookmarks |
| `activeTab` | Read the active tab's title, URL, and inline icon preview only when you open the quick-add popup |
| `https://suggestqueries.google.com/*` (optional host permission) | Request Google search suggestions only after you opt in; requested on toggle and removed when you turn the feature off |

No required `tabs`, `contextMenus`, or broad host permissions are requested (`https://suggestqueries.google.com/*` is optional and off by default), nor `unlimitedStorage` or `history`. `chrome.tabs.create()` only opens a URL and does not require the `tabs` permission.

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
src/popup/              Quick-add favorites popup entry point
src/storage/            Chrome storage and IndexedDB persistence
src/shared/             Validation, image processing, favicon, and object URL helpers
src/styles/             Theme tokens and component styles
newtab.html             Extension new tab page and native UI elements
popup.html              Toolbar quick-add favorites popup
design/                 UI prototypes and screenshots
docs/                   Design and implementation documentation
```

## Documentation

- [Design specification](docs/superpowers/specs/2026-12-23-startly-newtab-design.md)
- [Implementation plan](docs/superpowers/plans/2026-12-23-startly-newtab.md)
- [Search history and suggestions plan](docs/superpowers/plans/2026-12-25-search-history-suggestions.md)
- [Chrome Web Store preparation](CHROMEWEBSTORE.md)
