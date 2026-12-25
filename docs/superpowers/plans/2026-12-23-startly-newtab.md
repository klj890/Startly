# Startly New Tab Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个具有本地网站快捷方式、持久化图标、自定义背景、明暗主题、网页搜索和 Chrome 书签快捷访问的 Manifest V3 Chrome 新标签页扩展。

**Architecture:** 使用原生 TypeScript 和 DOM，以 `newtab.html` 作为唯一扩展页面。小型元数据进入 `chrome.storage.local`，图标与背景 Blob 进入 IndexedDB；功能模块通过明确的 TypeScript 接口通信，UI 使用已确认的玻璃质感设计。

**Tech Stack:** Manifest V3、TypeScript、Vite、原生 CSS Grid、原生 Dialog 与 Popover、IndexedDB、Chrome Storage API、Chrome Bookmarks API、Chrome `_favicon`。

**Spec:** `docs/superpowers/specs/2026-12-23-startly-newtab-design.md`

## Global Constraints

- 最多保存 100 个快捷方式；首屏后纵向滚动，不分页。
- 主题为 `system | light | dark`，默认 `system`；系统模式必须实时响应操作系统切换。
- 只申请 `storage`、`favicon`、`topSites` 和 `bookmarks` 权限，不申请 `tabs`、必需主机权限或 `unlimitedStorage`。书签仅只读展示，不修改或删除。（0.4.0 起另增加默认未授予的可选主机权限 `https://suggestqueries.google.com/*`，详见 `2026-12-25-search-history-suggestions.md`。）
- 首版无运行时框架、无后端、无远程脚本、无在线图标或壁纸服务。
- 用户网站只接受 `http:` 和 `https:`；名称最长 80 字符，URL 最长 2048 字符。
- 用户图片只接受 PNG、JPEG、WebP；图标输入最大 2 MB，背景输入最大 10 MB。
- 图标输出最长边 128 px、目标不超过 256 KB；背景输出最长边不超过 2560 px。
- 所有用户文本通过 `textContent` 或表单值渲染，禁止把用户输入拼入 `innerHTML`。
- 所有功能必须在真实 Chrome 的已加载扩展中验收；Vite 开发服务器只用于静态布局检查。
- 当前项目没有测试工具链，本计划使用 TypeScript 检查、构建和真实 Chrome 手工验收，不新增测试脚手架。

## Review Focus

- 非法或伪装 URL：`javascript:`、空主机、超长输入必须被 Task 5 拒绝，不能成为可点击链接。
- 异步图标竞争：编辑 URL 或删除网站后旧请求才返回，Task 6 必须丢弃过期结果。
- 背景替换中途失败：Task 8 必须保留旧背景，并清理未引用的新 Blob。
- 系统主题与固定主题竞争：Task 4 必须保证固定 `light` 或 `dark` 不被媒体查询事件覆盖。
- 脏数据与资源丢失：Task 3、5、6、8 必须逐项隔离非法记录，并使用字母图标或预设背景继续启动。

## File Structure

```text
package.json
package-lock.json
tsconfig.json
vite.config.ts
newtab.html
public/
  manifest.json
  icons/startly-16.png
  icons/startly-32.png
  icons/startly-48.png
  icons/startly-128.png
  backgrounds/morning-forest.svg
  backgrounds/sunset.svg
  backgrounds/coast.svg
  backgrounds/oat.svg
  backgrounds/dusk.svg
  backgrounds/ink.svg
src/
  types.ts
  newtab/main.ts
  styles/tokens.css
  styles/base.css
  styles/components.css
  styles/bookmarks.css
  styles/search.css
  shared/validation.ts
  shared/images.ts
  shared/object-urls.ts
  storage/local.ts
  storage/db.ts
  storage/assets.ts
  features/theme/theme.ts
  features/theme/theme-controls.ts
  features/shortcuts/shortcut-model.ts
  features/shortcuts/shortcut-grid.ts
  features/shortcuts/shortcut-dialog.ts
  features/shortcuts/shortcut-icons.ts
  features/shortcuts/shortcut-ordering.ts
  features/background/background-model.ts
  features/background/background-controls.ts
  features/bookmarks/bookmarks.ts
  features/search/search.ts
```

职责边界：

- `storage` 只处理持久化与数据校验，不操作 DOM。
- `shortcut-model` 和 `background-model` 负责状态变更及存储调用顺序。
- `shortcut-grid`、`shortcut-dialog`、`theme-controls`、`background-controls` 负责 DOM 和事件。
- `main.ts` 组合模块、持有当前状态、触发完整渲染，不包含图片处理或存储细节。
- `tokens.css` 只定义语义化主题变量；组件不得直接硬编码明暗文字颜色。

---

### Task 1: 补全明暗主题视觉稿

**Files:**
- Modify: `design/startly-ui.html`
- Create: `design/startly-light.png`
- Create: `design/startly-dark-settings.png`

**Interfaces:**
- Consumes: 已确认的主页、设置侧栏和编辑弹窗布局。
- Produces: `data-theme="light" | "dark"`、浅色主页和深色设置面板的视觉基准。

- [ ] **Step 1: 把现有颜色改为语义变量**

在原型中定义下列变量，并让组件引用变量：

```css
:root[data-theme='light'] {
  color-scheme: light;
  --text-primary: #20231f;
  --text-secondary: #586257;
  --surface-card: rgba(255, 255, 255, .58);
  --surface-panel: #f6f7f2;
  --border-subtle: rgba(32, 35, 31, .16);
  --focus-ring: #405c25;
}
:root[data-theme='dark'] {
  color-scheme: dark;
  --text-primary: #f4f7ef;
  --text-secondary: rgba(244, 247, 239, .68);
  --surface-card: rgba(18, 45, 40, .32);
  --surface-panel: #202923;
  --border-subtle: rgba(255, 255, 255, .18);
  --focus-ring: #d9f99d;
}
```

- [ ] **Step 2: 在设置侧栏加入外观控件**

在背景区域之前加入“跟随系统 / 浅色 / 深色”三段控件。原型通过 `?theme=light` 和 `?theme=dark` 固定主题，通过 `?view=settings` 打开设置。

- [ ] **Step 3: 导出并检查两张新增设计图**

使用本机 Chrome 以 1440×900、设备缩放 1 导出浅色主页和深色设置面板。用图片读取工具检查正文、次要文字、输入框、焦点轮廓和背景勾选状态。

- [ ] **Step 4: 验收设计状态**

依次打开 `?view=home&theme=light`、`?view=home&theme=dark`、`?view=settings&theme=light`、`?view=settings&theme=dark`、`?view=edit&theme=dark`，确认没有仍使用旧硬编码颜色的组件。

### Task 2: 创建 Manifest V3 与 Vite 工程骨架

**Files:**
- Create: `package.json`
- Create: `package-lock.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `newtab.html`
- Create: `public/manifest.json`
- Create: `public/icons/startly-*.png`
- Create: `src/newtab/main.ts`
- Create: `src/styles/tokens.css`
- Create: `src/styles/base.css`
- Create: `src/styles/components.css`

**Interfaces:**
- Consumes: Task 1 的设计变量和静态结构。
- Produces: 可加载的 `dist/newtab.html`、扩展图标和全局 CSS。

- [ ] **Step 1: 建立最小工程配置**

`package.json` 使用以下脚本，并把 `vite`、`typescript`、`@types/chrome` 放入开发依赖：

```json
{
  "name": "startly",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview"
  }
}
```

`vite.config.ts` 使用根目录 `newtab.html` 作为唯一输入：

```ts
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  build: {
    rollupOptions: {
      input: fileURLToPath(new URL('./newtab.html', import.meta.url))
    }
  }
})
```

- [ ] **Step 2: 添加 Manifest**

```json
{
  "manifest_version": 3,
  "name": "Startly",
  "description": "A calm, local-first start page.",
  "version": "0.1.0",
  "permissions": ["storage", "favicon", "topSites", "bookmarks"],
  "icons": {
    "16": "icons/startly-16.png",
    "32": "icons/startly-32.png",
    "48": "icons/startly-48.png",
    "128": "icons/startly-128.png"
  },
  "chrome_url_overrides": {
    "newtab": "newtab.html"
  }
}
```

- [ ] **Step 3: 接入静态页面**

把原型中的品牌、欢迎语、空状态、设置入口和原生对话框结构移植到 `newtab.html`。页面只引用 `/src/newtab/main.ts`，由该入口导入三份 CSS；禁止保留原型中的内联脚本。

- [ ] **Step 4: 构建并加载真实扩展**

Run:

```bash
npm install
npm run build
```

Expected: `dist/manifest.json`、`dist/newtab.html` 和本地资源存在，TypeScript 无错误。在 `chrome://extensions` 开启开发者模式并加载 `dist`，打开新标签页应显示 Startly。

### Task 3: 实现版本化存储、资产仓库和启动恢复

**Files:**
- Create: `src/types.ts`
- Create: `src/shared/validation.ts`
- Create: `src/storage/local.ts`
- Create: `src/storage/db.ts`
- Create: `src/storage/assets.ts`
- Modify: `src/newtab/main.ts`

**Interfaces:**
- Produces:

```ts
loadAppData(): Promise<{ shortcuts: Shortcut[]; settings: Settings }>
saveShortcuts(shortcuts: Shortcut[]): Promise<void>
saveSettings(settings: Settings): Promise<void>
putAsset(record: AssetRecord): Promise<void>
getAsset(key: string): Promise<AssetRecord | null>
deleteAsset(key: string): Promise<void>
reconcileAssets(shortcuts: Shortcut[], settings: Settings): Promise<void>
```

- [ ] **Step 1: 定义唯一数据类型**

把 spec 第 5 节的 `Shortcut`、`Settings`、`BackgroundSettings`、`AssetRecord`、`ThemeMode` 原样写入 `src/types.ts`，并导出：

```ts
export const MAX_SHORTCUTS = 100
export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  theme: 'system',
  background: {
    type: 'preset',
    presetId: 'morning-forest',
    imageKey: null,
    fit: 'cover',
    overlay: null
  }
}
```

- [ ] **Step 2: 实现本地元数据读写**

`storage/local.ts` 封装 Promise 形式 API，并检查 `chrome.runtime.lastError`。两个键都不存在时写入 `DEFAULT_SETTINGS` 的深拷贝和空数组。读取时对每条快捷方式检查 `id/title/url/iconKey/order`；非法项跳过，`settings.version !== 1` 时使用默认值。保存前复制数组，避免 UI 后续修改引用。

- [ ] **Step 3: 实现 IndexedDB 仓库**

`storage/db.ts` 打开 `startly-assets` 版本 1，在 `onupgradeneeded` 中创建 `assets` 对象仓库：

```ts
const request = indexedDB.open('startly-assets', 1)
request.onupgradeneeded = () => {
  const db = request.result
  if (!db.objectStoreNames.contains('assets')) {
    db.createObjectStore('assets', { keyPath: 'key' })
  }
}
```

`putAsset/getAsset/deleteAsset` 都必须等待事务完成，不能只等待单个 `IDBRequest.onsuccess`。

- [ ] **Step 4: 实现资产对账**

`reconcileAssets` 计算所有 `iconKey` 和当前 `background.imageKey` 的集合，只删除集合外的 `icon:`、`background:` 记录。无法识别的键保持不动。`main.ts` 每次启动完成 `loadAppData()` 后调用一次对账，再开始图标和背景渲染。

- [ ] **Step 5: 验证空、脏、缺失状态**

在真实扩展 DevTools 中分别设置空存储、非法快捷方式、错误设置版本和指向不存在 Blob 的 `iconKey`。刷新后应得到空状态、跳过非法项、恢复默认设置、使用字母图标，控制台无未捕获异常。

### Task 4: 实现浅色、深色和跟随系统主题

**Files:**
- Create: `src/features/theme/theme.ts`
- Create: `src/features/theme/theme-controls.ts`
- Modify: `src/styles/tokens.css`
- Modify: `src/styles/components.css`
- Modify: `newtab.html`
- Modify: `src/newtab/main.ts`

**Interfaces:**
- Consumes: `loadAppData()`、`saveSettings()`、`Settings.theme`。
- Produces:

```ts
resolveTheme(mode: ThemeMode): 'light' | 'dark'
applyTheme(mode: ThemeMode): 'light' | 'dark'
watchSystemTheme(getMode: () => ThemeMode): () => void
```

- [ ] **Step 1: 实现主题解析和应用**

```ts
const darkMedia = window.matchMedia('(prefers-color-scheme: dark)')

export function resolveTheme(mode: ThemeMode): 'light' | 'dark' {
  return mode === 'system' ? (darkMedia.matches ? 'dark' : 'light') : mode
}

export function applyTheme(mode: ThemeMode): 'light' | 'dark' {
  const resolved = resolveTheme(mode)
  document.documentElement.dataset.theme = resolved
  document.documentElement.style.colorScheme = resolved
  return resolved
}
```

`watchSystemTheme` 使用 `addEventListener('change', ...)`，回调内先检查 `getMode() === 'system'`，返回清理监听器的函数。

- [ ] **Step 2: 应用 Task 1 的语义变量**

组件只引用 `--text-primary`、`--surface-card`、`--surface-panel` 等变量。背景预设和自定义图片不作为主题变量，切换主题不得清除背景。

- [ ] **Step 3: 建立设置侧栏与主题控件**

把设置侧栏实现为原生 `<dialog aria-labelledby="settings-title">`，通过 `showModal()` 打开。三段控件使用真实按钮和 `aria-pressed`；选择后立即 `applyTheme(mode)` 并 `saveSettings()`。保存失败时恢复之前模式并显示错误。

- [ ] **Step 4: 避免首屏主题闪烁**

`main.ts` 在读取设置并调用 `applyTheme()` 前保持应用容器 `hidden`，完成后移除 `hidden`。主题初始化失败时使用 `system`，仍显示页面并给出可理解提示。

- [ ] **Step 5: 实机验收**

依次选择浅色、深色并刷新；选择跟随系统后切换 macOS 外观，页面应实时变化。固定浅色或深色时再切换系统外观，页面不得变化。用 Esc 关闭设置后，键盘焦点返回设置按钮。

### Task 5: 实现快捷方式新增、编辑、删除和 100 个上限

**Files:**
- Create: `src/features/shortcuts/shortcut-model.ts`
- Create: `src/features/shortcuts/shortcut-grid.ts`
- Create: `src/features/shortcuts/shortcut-dialog.ts`
- Modify: `src/shared/validation.ts`
- Modify: `src/newtab/main.ts`
- Modify: `src/styles/components.css`

**Interfaces:**
- Consumes: `Shortcut[]`、`saveShortcuts()`、`deleteAsset()`。
- Produces:

```ts
normalizeHttpUrl(raw: string): string
createShortcut(input: { title: string; url: string }, current: Shortcut[]): Shortcut[]
updateShortcut(id: string, input: { title: string; url: string }, current: Shortcut[]): Shortcut[]
removeShortcut(id: string, current: Shortcut[]): Shortcut[]
renderShortcuts(container: HTMLElement, shortcuts: Shortcut[]): void
```

- [ ] **Step 1: 实现 URL 与字段校验**

```ts
export function normalizeHttpUrl(raw: string): string {
  const value = raw.trim()
  if (!value || value.length > 2048) throw new Error('请输入不超过 2048 字符的网站地址')
  const candidate = /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(value) ? value : `https://${value}`
  const url = new URL(candidate)
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname) {
    throw new Error('仅支持有效的 HTTP 或 HTTPS 地址')
  }
  return url.toString()
}
```

名称去除首尾空白后必须为 1–80 个字符。表单使用可见 `<label>`，错误写入对应字段旁的错误元素。

- [ ] **Step 2: 实现纯数据变更函数**

新增使用 `crypto.randomUUID()`，`order` 取当前数组长度，`createdAt/updatedAt` 使用 `Date.now()`，`iconKey` 初始为 `null`。编辑保留 `id/order/createdAt`，只修改名称、URL 和 `updatedAt`。`current.length >= 100` 时新增直接抛出“最多保存 100 个网站”。

- [ ] **Step 3: 实现网格和空状态**

每个卡片用 `<article>` 包裹独立 `<a>` 与编辑 `<button>`。网站名称和域名使用 `textContent`，图标缺失时使用名称首个非空白字符。0、1、7、8、100 个状态下均使用同一 Grid；达到 100 个时禁用添加入口并显示原因。

- [ ] **Step 4: 实现添加与编辑对话框**

原生 `<dialog>` 打开时聚焦名称字段。保存期间禁用保存按钮，调用模型函数后等待 `saveShortcuts()` 成功再关闭；失败时保留表单内容并恢复按钮。URL 变化时清除旧 `iconKey`，由 Task 6 重新获取。

- [ ] **Step 5: 实现删除确认与清理**

删除确认使用另一个原生对话框，默认聚焦“保留”。确认后先 `saveShortcuts()`，再关闭并重新渲染，最后异步 `deleteAsset('icon:' + id)`；资产删除失败不影响已删除的网站记录。

- [ ] **Step 6: 实机验收边界输入**

验证空名称、81 字符名称、空 URL、`javascript:alert(1)`、`file:///etc/passwd`、无主机地址和 2049 字符 URL 均被拒绝。添加到 100 个应成功，第 101 个被拒绝；刷新后顺序、内容和数量保持一致，快速双击保存只生成一个记录。

### Task 6: 获取、压缩并持久化网站图标

**Files:**
- Create: `src/features/shortcuts/shortcut-icons.ts`
- Create: `src/shared/images.ts`
- Create: `src/shared/object-urls.ts`
- Modify: `src/features/shortcuts/shortcut-dialog.ts`
- Modify: `src/features/shortcuts/shortcut-grid.ts`

**Interfaces:**
- Consumes: `putAsset()`、`getAsset()`、`updateShortcut()`、当前快捷方式状态。
- Produces:

```ts
faviconUrl(pageUrl: string): string
captureFavicon(shortcutId: string, pageUrl: string): Promise<AssetRecord>
processIconFile(file: File, shortcutId: string): Promise<AssetRecord>
resolveAssetUrl(key: string | null): Promise<string | null>
```

- [ ] **Step 1: 实现 Chrome favicon 地址**

```ts
export function faviconUrl(pageUrl: string): string {
  const url = new URL(chrome.runtime.getURL('/_favicon/'))
  url.searchParams.set('pageUrl', pageUrl)
  url.searchParams.set('size', '128')
  return url.toString()
}
```

`captureFavicon` 使用以下请求，8 秒后中止；随后检查 HTTP 状态、`blob.type` 和真实图片解码，再交给统一图片压缩函数：

```ts
const response = await fetch(faviconUrl(pageUrl), {
  signal: AbortSignal.timeout(8000)
})
if (!response.ok) throw new Error(`图标请求失败：${response.status}`)
const sourceBlob = await response.blob()
```

- [ ] **Step 2: 实现安全的栅格图片处理**

`shared/images.ts` 先检查文件 MIME 和输入大小，再用 `createImageBitmap(file)` 验证真实内容。图标绘制到最长边 128 px 的 Canvas，通过以下 Promise 输出 WebP；浏览器不支持时输出 PNG：

```ts
const blob = await new Promise<Blob>((resolve, reject) => {
  canvas.toBlob(
    result => result ? resolve(result) : reject(new Error('图片编码失败')),
    'image/webp',
    .86
  )
})
bitmap.close()
```

结果超过 256 KB 时逐步降低 WebP 质量；仍超限则使用尺寸更小的 96 px 或 64 px 图标。禁止把上传 SVG 解码为 `<img>`。

- [ ] **Step 3: 保存并渲染 Blob**

成功压缩后先 `putAsset()`，再更新快捷方式的 `iconKey`。网格通过 `getAsset()` 获取 Blob 并创建 Object URL；集中管理地址，在重新渲染前释放旧地址。图片 `onerror` 回退字母图标。

- [ ] **Step 4: 处理异步竞争**

在发起请求前记录 `shortcutId` 和规范化 URL。`fetch` 和图片解码完成后，从当前状态重新查找记录；记录不存在或 URL 已变化时，直接丢弃结果，不写 IndexedDB。为同一网站只保留一个活动获取任务。

- [ ] **Step 5: 接入上传与重新获取**

编辑弹窗的上传输入设置 `accept="image/png,image/jpeg,image/webp"`。添加表单的 URL 失去焦点且通过校验时，如果名称仍为空，则使用去掉 `www.` 的主机名填充名称，并启动图标获取；后续手动输入优先于这次异步结果。重新获取始终使用当前保存的 URL；操作期间显示进度并禁用重复按钮，失败后保留现有图标。

- [ ] **Step 6: 实机验收持久化与失败**

添加真实网站后重启 Chrome 并断网，图标仍显示。模拟无图标网站、损坏上传、2 MB 以上输入和请求超时，网站记录仍存在。编辑 URL 后立即关闭弹窗，旧请求返回时不得覆盖新图标；删除后返回的旧请求不得重建资产。

### Task 7: 实现拖拽及键盘排序

**Files:**
- Create: `src/features/shortcuts/shortcut-ordering.ts`
- Modify: `src/features/shortcuts/shortcut-grid.ts`
- Modify: `src/features/shortcuts/shortcut-dialog.ts`
- Modify: `src/newtab/main.ts`

**Interfaces:**
- Consumes: 当前 `Shortcut[]`、`saveShortcuts()`。
- Produces:

```ts
moveShortcut(shortcuts: Shortcut[], id: string, targetIndex: number): Shortcut[]
normalizeOrder(shortcuts: Shortcut[]): Shortcut[]
```

- [ ] **Step 1: 实现唯一排序函数**

```ts
export function moveShortcut(shortcuts: Shortcut[], id: string, targetIndex: number): Shortcut[] {
  const from = shortcuts.findIndex(item => item.id === id)
  if (from < 0) return shortcuts
  const to = Math.max(0, Math.min(targetIndex, shortcuts.length - 1))
  const next = [...shortcuts]
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next.map((item, order) => ({ ...item, order }))
}
```

`normalizeOrder` 先按 `order` 稳定排序，再重写为从 0 开始的连续序号。

- [ ] **Step 2: 实现管理模式拖拽**

只在管理模式启用 `draggable="true"`。拖动开始记录卡片 id，拖动过程只显示插入指示线；`drop` 时调用 `moveShortcut()` 一次。禁止在每个 `dragover` 中写存储。

- [ ] **Step 3: 实现键盘等价操作**

编辑菜单提供“前移”和“后移”，分别调用目标索引 `currentIndex - 1`、`currentIndex + 1`。第一项禁用前移，最后一项禁用后移；操作完成后焦点保持在对应按钮。

- [ ] **Step 4: 实现失败回滚**

保存前保留旧数组副本。`saveShortcuts()` 失败时恢复副本、重新渲染并提示“排序未保存，请重试”。成功后才更新主状态。

- [ ] **Step 5: 实机验收**

验证拖到开头、末尾、原位置、快速重复拖放、只有一个卡片和 100 个卡片。刷新后顺序一致；前移/后移与拖拽结果一致；模拟存储失败后界面恢复原顺序。

### Task 8: 实现预设背景、本地上传和显示设置

**Files:**
- Create: `public/backgrounds/*.svg`
- Create: `src/features/background/background-model.ts`
- Create: `src/features/background/background-controls.ts`
- Modify: `src/shared/images.ts`
- Modify: `src/newtab/main.ts`
- Modify: `src/styles/components.css`

**Interfaces:**
- Consumes: `Settings.background`、资产仓库、`saveSettings()`、`createImageBitmap()` 图片处理。
- Produces:

```ts
applyBackground(settings: Settings, resolvedTheme: 'light' | 'dark'): Promise<void>
replaceBackground(file: File, current: Settings): Promise<Settings>
selectPreset(presetId: string, current: Settings): Promise<Settings>
```

- [ ] **Step 1: 添加六款本地预设**

将晨雾森林、落日余温、静谧海岸、燕麦拿铁、薄暮紫、极简墨黑制作成本地 SVG。预设 id 固定为 `morning-forest`、`sunset`、`coast`、`oat`、`dusk`、`ink`，不得使用远程图片 URL。

- [ ] **Step 2: 实现背景预览**

`applyBackground` 对预设设置本地资源地址，对自定义背景读取 IndexedDB Blob 并创建 Object URL。`fit` 映射为：

```ts
const fitStyles = {
  cover: { backgroundSize: 'cover', backgroundRepeat: 'no-repeat' },
  contain: { backgroundSize: 'contain', backgroundRepeat: 'no-repeat' },
  tile: { backgroundSize: 'auto', backgroundRepeat: 'repeat' }
} as const
```

`overlay === null` 时深色使用 0.24、浅色使用 0.12，否则使用已保存的 0–0.70 数值。

- [ ] **Step 3: 实现背景图片压缩**

校验输入 MIME 和 10 MB 上限，真实解码后等比缩放到最长边 2560 px，以 WebP 0.86 编码。若输出大于原文件且原文件属于允许的栅格类型，则保留原 Blob；记录真实宽高和 MIME。

- [ ] **Step 4: 实现可恢复的替换顺序**

`replaceBackground` 必须按以下顺序执行：

```ts
await putAsset(newRecord)
const next = structuredClone(current)
next.background = {
  type: 'image',
  presetId: current.background.presetId,
  imageKey: newRecord.key,
  fit: current.background.fit,
  overlay: current.background.overlay
}
try {
  await saveSettings(next)
} catch (error) {
  try {
    await deleteAsset(newRecord.key)
  } catch (cleanupError) {
    console.warn('未引用背景将在下次启动时清理', cleanupError)
  }
  throw error
}
if (oldImageKey) {
  try {
    await deleteAsset(oldImageKey)
  } catch (cleanupError) {
    console.warn('旧背景将在下次启动时清理', cleanupError)
  }
}
return next
```

选择预设成功保存后才删除旧自定义背景，使用户切回图片前不保留无引用资产。

- [ ] **Step 5: 接入设置控件**

背景预设使用 radio、可见名称和勾选图标；上传按钮关联文件输入；填充方式使用 `aria-pressed`；遮罩滑块使用 `<label>` 和 `<output>`。每次变更先即时预览，只有 `saveSettings()` 成功后才更新主状态，保存失败时重新应用旧设置；“完成”按钮只负责关闭侧栏。

- [ ] **Step 6: 实机验收**

逐一验证六款预设、三种填充方式、遮罩边界 0/70、PNG/JPEG/WebP 上传、10 MB 以上文件、伪造扩展名、损坏图片和缺失 Blob。上传后重启及断网仍显示。模拟新资产成功但设置写入失败，必须恢复旧背景且无新资产残留。

### Task 9: 完成响应式、无障碍、异常回归与发布构建

**Files:**
- Modify: `newtab.html`
- Modify: `src/newtab/main.ts`
- Modify: `src/styles/base.css`
- Modify: `src/styles/components.css`
- Modify: `src/shared/object-urls.ts`

**Interfaces:**
- Consumes: 所有前序公开接口。
- Produces: 可交付的 `dist`、完整实机验收结果和可重复构建命令。

- [ ] **Step 1: 完成响应式和减少动态效果**

在 1440×900、1280×800、800×900、390×844 下检查网格、设置侧栏和编辑弹窗。390 px 下卡片单列、设置宽度不超过视口。加入：

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    scroll-behavior: auto !important;
    transition-duration: .01ms !important;
    animation-duration: .01ms !important;
  }
}
```

- [ ] **Step 2: 完成键盘和屏幕阅读器检查**

仅用 Tab、Shift+Tab、Enter、Space、Esc 完成添加、编辑、删除、排序、主题和背景操作。所有图标按钮具有可访问名称，对话框具有 `aria-labelledby`，不额外添加手工焦点陷阱或 `aria-modal`。检查 200% 缩放时无控件被遮挡。

- [ ] **Step 3: 完成资源生命周期检查**

反复切换背景、编辑图标和重新渲染 100 个卡片，确认旧 Object URL 被释放。删除快捷方式和背景后执行 `reconcileAssets()`，IndexedDB 中不应保留无引用记录。

- [ ] **Step 4: 执行完整异常矩阵**

按 spec 第 10 节逐项验证正常、破坏性、时序和环境场景。特别覆盖：空存储、脏存储、图标晚返回、重复保存、100/101 边界、图片写入失败、系统主题反复切换、离线和浏览器重启。

- [ ] **Step 5: 执行最终构建并检查交付目录**

Run:

```bash
npm run build
```

Expected: 命令零退出；`dist` 包含 Manifest、唯一新标签页、脚本、样式、图标和六款背景。检查产物没有指向 `localhost`、远程脚本或源码绝对路径。

- [ ] **Step 6: 从最终产物完成一次干净验收**

在 Chrome 扩展页移除旧测试扩展，再加载最终 `dist`。从空数据开始完成“添加网站 → 保存图标 → 拖拽排序 → 更换背景 → 切换主题 → 重启浏览器”的完整流程，最后确认所有状态保持。

### Task 10: 增加 Chrome 书签快捷访问

**Files:**
- Modify: `newtab.html`
- Modify: `public/manifest.json`
- Modify: `src/newtab/main.ts`
- Create: `src/styles/bookmarks.css`
- Create: `src/features/bookmarks/bookmarks.ts`

**Interfaces:**
- Consumes: `normalizeHttpUrl()`、`faviconUrl()` 和现有语义化主题变量。
- Produces: `initializeBookmarks()`，只读展示书签栏并提供目录、搜索和书签管理器入口。

- [ ] **Step 1: 实现原生 Popover 与只读目录**

顶栏书签按钮使用 `commandfor="bookmarks-popover"` 和 `command="toggle-popover"`。通过 `chrome.bookmarks.getTree()` 定位书签栏，递归渲染文件夹和 HTTP(S) 链接；其他协议不生成链接。

- [ ] **Step 2: 实现搜索、返回和实时更新**

搜索调用 `chrome.bookmarks.search({ query })`，再按书签栏子树 ID 过滤。使用渲染代次丢弃旧异步结果；当前目录被删除时回到根目录。面板打开时监听创建、修改、删除和移动事件并刷新。

- [ ] **Step 3: 完成异常和实机验收**

覆盖空书签栏、空目录、无结果、非法协议、权限缺失、搜索失败、目录删除、Esc/外部点击关闭、普通点击、`⌘ + 点击`、书签管理器和 390px 布局。确认书签异常不影响快捷方式。

### Task 11: 增加网页搜索入口

**Files:**
- Modify: `newtab.html`
- Modify: `src/types.ts`
- Modify: `src/shared/validation.ts`
- Modify: `src/newtab/main.ts`
- Create: `src/styles/search.css`
- Create: `src/features/search/search.ts`

**Interfaces:**
- Consumes: 现有设置串行队列、语义化主题变量和 `chrome.tabs.create()`。
- Produces: `buildSearchUrl()`、`syncSearchControls()`、`initializeSearch()`，设置新增 `searchEngine`。

- [ ] **Step 1: 实现搜索表单和主题样式**

在欢迎区与快捷方式之间加入 `<search>`、原生 GET 表单、可见标签、引擎选择和提交按钮。支持明暗主题、清晰焦点、48px 触控目标和窄屏布局。

- [ ] **Step 2: 实现引擎持久化与提交**

支持 Google、Bing、百度，旧设置回退 Google。普通 Enter 当前页打开，⌘/Ctrl + Enter 新标签页打开；保留 IME 安全处理，空内容和超长输入不提交。

- [ ] **Step 3: 实机验收**

覆盖中文、特殊字符、空内容、500/501 字符、输入法组合状态、引擎持久化、当前页/新标签页、设置写入失败、明暗主题和 390px 布局。确认没有新增必需 Manifest 权限，且未开启联网建议时未提交就没有搜索网络请求（0.4.0 起用户显式开启联网建议后，输入阶段会向 Google 发送预测请求）。

## Execution Notes

任务按 1 → 11 串行执行，因为后续任务依赖前面的类型、存储接口和页面结构。每个任务完成后先执行该任务的真实 Chrome 验收，再进入下一任务；任何失败都在当前任务修复，不把已知异常带入最终集成。
