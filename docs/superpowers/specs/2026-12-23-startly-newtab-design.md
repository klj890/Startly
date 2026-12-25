# Startly 新标签页扩展设计说明

> 当前版本：0.4.0。搜索历史与可选联网预测详见[搜索历史与预测实施计划](../plans/2026-12-25-search-history-suggestions.md)。

## 1. 产品目标

Startly 是一个 Manifest V3 Chrome 新标签页扩展，用本地快捷方式、持久化网站图标、可自定义背景和明暗主题替代 Chrome 新标签页。默认不依赖网络服务，刷新页面或重启浏览器后数据仍然可用。

已确认的视觉稿：

- `design/startly-home.png`：深色主页。
- `design/startly-settings.png`：暖白色背景设置侧栏。
- `design/startly-edit.png`：居中快捷方式编辑弹窗。
- `design/startly-ui.html`：可交互视觉原型。
- `design/startly-search-dark.png`：深色搜索栏。
- `design/startly-search-picker.png`：主题化搜索引擎展开菜单。
- `design/startly-search-light.png`：浅色搜索栏。
- `design/startly-search-mobile.png`：390px 移动端搜索栏。

## 2. 范围

### 首版包含

- 新增、编辑、删除网站快捷方式。
- 最多保存 100 个快捷方式，四列网格起步，超出首屏后纵向滚动。
- 拖拽排序，并提供键盘可操作的“前移 / 后移”操作。
- 通过 Chrome `_favicon` 获取并保存网站图标。
- 手动上传或重新获取图标，失败时显示网站名称首字母。
- 六款内置背景、本地图片上传、填充方式和遮罩强度设置。
- 浅色、深色、跟随系统三种外观模式，默认跟随系统。
- 本地持久化、异常提示和可重复加载的扩展构建产物。
- 通过 `chrome.topSites.get()` 手动同步原新标签页常用网站，按规范化 URL 去重，保留现有记录并遵守 100 个上限。
- 顶栏书签按钮打开书签栏快捷面板，支持文件夹导航、全局搜索、新标签打开和书签管理器入口；书签数据只读。
- 主页欢迎区下方提供网页搜索栏，支持 Google、Bing、百度，Enter 当前页搜索，⌘/Ctrl + Enter 新标签页搜索。
- 本地最近搜索默认开启，最多 10 条、去重、跨标签页同步，支持单条删除和全部清除；无痕上下文不读写持久化历史。
- 可选 Google 联网搜索建议默认关闭，用户主动授权可选主机权限后启用，仅 Google 引擎可用；关闭时取消请求、清空缓存并撤销权限。

### 首版不包含

- 云同步、账号、后端服务和远程配置。
- 快捷方式分组、文件夹、搜索和分页。
- 搜索引擎框、天气、时钟、待办等额外 widgets。
- 从 Chrome 书签批量导入。
- 在线图标服务、在线壁纸库和远程脚本。
- Google 账号搜索历史同步、Chrome 浏览器历史（`history` 权限）读取或清除；清除最近搜索只影响 Startly 本地记录。

## 3. 信息架构与交互

### 主页

顶部包含 Startly 品牌、管理模式按钮、书签按钮和设置按钮。主区域由欢迎语、快捷方式数量、卡片网格组成。1440×900 下首屏展示 7 个网站及一个添加入口；卡片数量增加后自然换行并纵向滚动。

每张卡片包含网站图标、名称、域名和编辑入口。卡片主体是真实链接，编辑按钮与链接分离，避免嵌套交互元素。管理模式显示拖拽手柄及排序提示。

### 添加快捷方式

使用原生 `<dialog>`。字段为网站名称、网站地址和图标。网站地址失去焦点后尝试生成名称和获取图标，用户可以继续修改。保存按钮在字段有效时可用。

### 编辑与删除

编辑弹窗复用添加表单，额外显示删除入口。删除需要二次确认。图标区域提供上传和重新获取；保存网站信息时不强制要求图标获取成功。

### 设置

设置侧栏使用原生模态 `<dialog>` 并定位为右侧抽屉。包含：

1. 外观：跟随系统、浅色、深色。
2. 页面背景：六款预设和本地图片上传。
3. 填充方式：覆盖、适应、平铺。
4. 背景遮罩：0–70%；`overlay: null` 表示自动使用深色模式 24%、浅色模式 12%，用户拖动滑块后保存具体数值。
5. 搜索：“保存最近搜索”（默认开启，关闭只停止后续写入、不清空已有记录）、“联网搜索建议”（默认关闭，切换时在用户手势最开始调用 `chrome.permissions.request`）和“清除最近搜索”按钮（清空 `startly.search-history`）。

设置变更立即预览，点击完成关闭。Esc、关闭按钮和取消操作均可用，焦点返回触发按钮。

### 书签快捷访问

书签按钮通过原生 Popover 打开非模态面板，默认显示 Chrome 书签栏。文件夹可逐级进入和返回；搜索覆盖书签栏及其全部子目录，但不包含“其他书签”等独立根目录。仅 HTTP(S) 书签显示为可点击链接，普通点击在当前标签页打开，`⌘ + 点击` 在新标签页打开。面板监听书签创建、修改、删除和移动事件；权限或读取失败时显示错误，不影响现有快捷方式。

### 网页搜索

搜索栏位于欢迎区与快捷方式之间，最大宽度 620px、高度 54px，沿用玻璃卡片和明暗主题。使用原生 `<search>` 与 GET 表单，包含可访问标签、可定制原生搜索引擎选择和图标提交按钮。快捷键提示仅在聚焦时出现。引擎选择保存在 `startly.settings.searchEngine`，旧设置缺省时回退 Google。

普通 Enter 在当前标签页提交，⌘/Ctrl + Enter 在新标签页提交。Enter 使用原生表单隐式提交，避免输入法选词误提交；自定义快捷键检查组合输入状态。关键词最长 500 字符，空内容或纯空格显示原生校验。

#### 最近搜索与联网建议（0.4.0 起）

- **本地最近搜索**：默认开启（`searchHistoryEnabled: true`）。仅在正式提交前记录（先 `record` 成功或确认降级再导航），按规范化关键词去重置顶，最多 10 条，通过 `navigator.locks` 串行化跨标签页读写并监听 `chrome.storage.onChanged` 实时刷新。关闭开关只停止后续写入，已有历史仍可查看、单删（按钮或 `Delete` 键）或全清。存储失败降级到当前页面内存且不阻断导航。无痕上下文只保留当前页面内存态，不读写 `chrome.storage.local` 中的历史键。
- **下拉面板与快捷键**：聚焦空输入只展示本地历史组，不发预测请求；非空输入时历史按大小写不敏感子串过滤。`ArrowDown`/`ArrowUp` 在合并项中循环移动（更新 `aria-activedescendant`），`Enter` 搜索高亮项（`⌘/Ctrl + Enter` 新标签打开），高亮历史项按 `Delete` 删除该条，`Esc` 取消请求并收起面板但保留输入与焦点，`Tab` 关闭面板并正常移动焦点。所有历史与预测文本一律使用 `textContent` 渲染，不使用 `innerHTML`。
- **联网搜索建议**：默认关闭（`searchSuggestionsEnabled: false`）。用户开启开关时同步调用 `chrome.permissions.request({ origins: ['https://suggestqueries.google.com/*'] })`，授权并保存设置成功后才生效；拒权、撤销权限或保存失败均回滚为关闭。仅 Google 引擎、非无痕、权限已授予且开关开启时请求 `https://suggestqueries.google.com/complete/search?client=chrome&q=...`：输入去空格后至少 2 字符、300ms 防抖、单请求、3 秒超时、失败冷却 60 秒、内存缓存 20 组、响应上限 64KB/8 条/每条 200 字符。请求使用 `credentials: 'omit'`、`referrerPolicy: 'no-referrer'`、`cache: 'no-store'`，输入法组合期间不发请求。输入变化、切换引擎、关闭预测、撤销权限、提交、`Esc`、`blur` 和 `pagehide` 都会取消在途请求并校验代次防止旧响应覆盖。
- **隐私边界**：开启联网建议意味着输入文本在正式提交搜索前发送给 Google。功能不同步 Google 账号历史；关闭联网建议会取消请求、清空缓存并移除可选权限；清除最近搜索只清除 Startly 本地数据，不影响 Chrome 浏览器历史或 Google 账号中的活动记录。

## 4. 明暗主题

### 模式

```ts
type ThemeMode = 'system' | 'light' | 'dark'
type ResolvedTheme = 'light' | 'dark'
```

默认 `system`。选择 `system` 时监听 `matchMedia('(prefers-color-scheme: dark)')` 的变化；选择固定模式后，系统切换不改变页面。

### 视觉规则

- 使用语义化 CSS 变量，例如 `--text-primary`、`--surface-card`、`--surface-panel`、`--border-subtle` 和 `--focus-ring`。
- 深色模式沿用当前森林背景、白色文字和半透明深色卡片；面板使用深灰绿色表面。
- 浅色模式使用深灰文字、半透明白色卡片和暖白色面板。
- 设置 `color-scheme`，让表单、滚动条和原生控件匹配当前模式。
- 主题与背景独立保存。切换主题不删除自定义背景；浅色模式使用浅色遮罩，深色模式使用深色遮罩。
- 焦点轮廓、正文和控件边框满足可读性要求；不能只通过颜色表达选中状态，背景预设同时显示勾选图标。
- 首屏初始化时先解析主题再显示应用，避免系统深色模式出现白色闪屏。

## 5. 数据模型

```ts
interface Shortcut {
  id: string
  title: string
  url: string
  iconKey: string | null
  order: number
  createdAt: number
  updatedAt: number
}

interface BackgroundSettings {
  type: 'preset' | 'image'
  presetId: string
  imageKey: string | null
  fit: 'cover' | 'contain' | 'tile'
  overlay: number | null
}

type SearchEngine = 'google' | 'bing' | 'baidu'

interface Settings {
  version: 1
  theme: ThemeMode
  background: BackgroundSettings
  searchEngine: SearchEngine
  searchHistoryEnabled: boolean
  searchSuggestionsEnabled: boolean
}

interface SearchHistoryEntry {
  id: string
  query: string
  lastUsedAt: number
}

interface AssetRecord {
  key: string
  blob: Blob
  mime: 'image/png' | 'image/jpeg' | 'image/webp'
  width: number
  height: number
  createdAt: number
}
```

`chrome.storage.local` 使用两个键：

- `startly.shortcuts`：`Shortcut[]`。
- `startly.settings`：`Settings`（旧设置缺少 `searchHistoryEnabled` / `searchSuggestionsEnabled` 时分别回退 `true` / `false`）。
- `startly.search-history`：`SearchHistoryEntry[]`（最多 10 条，仅本地存储，不同步到云端）。

IndexedDB 数据库为 `startly-assets`，版本 1，对象仓库为 `assets`，主键为 `key`。图标键为 `icon:<shortcutId>`；背景键为 `background:<uuid>`。

元数据和 Blob 分离：快捷方式只保存图标键，设置只保存背景键。渲染时通过 `URL.createObjectURL()` 创建临时地址，并在替换或销毁时调用 `URL.revokeObjectURL()`。

## 6. 核心流程

### 新增网站

1. 规范化 URL，只接受 `http:` 和 `https:`。
2. 检查当前数量小于 100，生成 `crypto.randomUUID()`。
3. 先保存 `iconKey: null` 的快捷方式，让添加操作不被图标网络或缓存状态阻塞。
4. 请求 `chrome.runtime.getURL('/_favicon/')?pageUrl=<url>&size=128`。
5. 成功时写入 IndexedDB，再更新 `iconKey`；失败时保留字母占位图标。
6. 异步请求返回时再次确认快捷方式仍存在且 URL 未改变，避免旧请求覆盖新编辑。

### 删除网站

1. 弹出确认对话框。
2. 删除元数据并刷新界面。
3. 删除对应图标 Blob。
4. 若 Blob 删除失败，启动时的资产对账会清理无引用资产。

### 排序

1. 拖动时只更新视觉位置，不连续写存储。
2. 放置后生成新的连续 `order` 并一次性保存完整数组。
3. 保存失败时恢复原顺序并提示。
4. 编辑菜单中的“前移 / 后移”调用同一排序函数。

### 更换背景

1. 校验文件 MIME、大小和真实解码结果。
2. 压缩图片并写入新的背景键。
3. 更新 `startly.settings`。
4. 设置保存成功后删除旧背景。
5. 任一步骤失败时继续使用旧背景，并清理本次新增但未引用的资产。

## 7. 图片与图标规则

- 上传只接受 PNG、JPEG、WebP；不把 SVG 作为用户图片解码，避免主动内容风险。
- 图标输入文件最大 2 MB，解码后输出最长边 128 px，目标文件不超过 256 KB。
- 背景输入文件最大 10 MB，解码后最长边不超过 2560 px，使用 WebP 质量 0.86；若重编码结果更大则保留可安全解码的原始栅格图。
- 动图按首帧保存，首版不保留动画。
- 文件扩展名不能代替 MIME 和解码校验。
- `_favicon` 请求 8 秒后中止；无法获取、返回通用图标或读取失败时，不影响网站添加，用户可上传或重试。

## 8. Manifest 与依赖边界

```json
{
  "manifest_version": 3,
  "name": "Startly",
  "version": "0.4.0",
  "permissions": ["storage", "favicon", "topSites", "bookmarks"],
  "optional_host_permissions": ["https://suggestqueries.google.com/*"],
  "chrome_url_overrides": {
    "newtab": "newtab.html"
  }
}
```

使用 TypeScript、Vite、原生 DOM、CSS Grid、IndexedDB、原生 Dialog 和 Popover。首版不引入 UI 框架、拖拽库、状态管理库或远程资源。

申请 `bookmarks` 用于只读书签栏快捷访问；不申请必需 `host_permissions`、`tabs`、`history` 或 `unlimitedStorage`，`chrome.tabs.create()` 打开书签管理器不需要 `tabs` 权限。可选主机权限 `https://suggestqueries.google.com/*` 只在用户主动开启联网搜索建议时请求，关闭时移除。用户输入只通过 `textContent`、表单值和安全的 URL 属性进入页面，不拼接为 HTML。目标浏览器为支持 Invoker Commands 与 Popover 的现代 Chrome（Chrome 135 及以上）。

## 9. 异常与恢复

| 场景 | 预期行为 |
| --- | --- |
| 首次安装、存储为空 | 写入默认设置并显示空状态和添加入口 |
| URL 为空、格式错误或使用 `javascript:` | 字段旁提示，不保存 |
| 达到 100 个 | 禁止新增并显示明确上限提示 |
| 网站没有图标或请求超时 | 保留快捷方式和字母图标 |
| 图标请求在编辑或删除后才返回 | 丢弃过期结果 |
| 图片不是有效图片、过大或解码失败 | 保留旧图片并提示原因 |
| IndexedDB 或 `storage.local` 写入失败 | 回滚当前操作，不显示虚假成功 |
| 元数据存在但 Blob 丢失 | 显示字母图标或预设背景，不阻断页面 |
| 存储中存在非法字段 | 逐条校验，跳过非法快捷方式，设置回退默认值 |
| 重复点击保存或重复放置 | 通过操作状态和幂等键避免重复记录 |
| 系统主题在页面打开时改变 | 仅 `system` 模式实时更新 |

## 10. 验收矩阵

### 正常流程

- 构建后通过 `chrome://extensions` 加载 `dist`，新标签页显示 Startly。
- 新增、编辑、删除、拖拽和键盘排序在刷新后保持。
- 图标和自定义背景在浏览器重启、离线状态下保持。
- 三种主题模式正确工作，系统模式响应操作系统切换。
- 背景选择、上传、填充和遮罩即时预览并持久化。
- 书签面板支持开关、Esc/点击外部关闭、目录导航、搜索、空状态及书签管理器入口。
- 普通点击在当前标签页打开书签，`⌘ + 点击` 在新标签页打开。
- 网页搜索正确编码中文和特殊字符，引擎选择持久化，Enter 与 ⌘/Ctrl + Enter 打开方式正确。
- 中文输入法选词不触发搜索，空内容和 500 字符边界有明确校验。

### 破坏性与边界输入

- 空字符串、超长名称、畸形 URL、非 HTTP(S) 协议。
- 第 100 个可添加，第 101 个被拒绝。
- 0 个、1 个和 100 个卡片时布局均正常。
- 空文件、错误 MIME、伪造扩展名、超大图片和损坏图片。
- 图标缺失、Blob 丢失、存储字段损坏、历史字段缺省。
- 快速重复添加、重复保存、排序中刷新、上传后立即关闭页面。
- 空书签栏、空文件夹、无搜索结果、非 HTTP(S) 书签和书签权限缺失。
- 搜索乱序返回、当前文件夹被删除、搜索时发生书签变更。

### 环境与时序

- 全新浏览器配置和已有旧数据的配置均能启动。
- 图标请求晚于编辑或删除返回时不覆盖新状态。
- 背景替换过程中模拟写入失败，旧背景仍可使用。
- 浅色/深色系统主题来回切换，不出现闪烁或错误控件颜色。
- 窄屏、200% 缩放和键盘-only 操作不存在不可达控件。

## 11. 完成标准

- `npm run build` 和 TypeScript 检查通过。
- 真实 Chrome 中完成上述正常流程和异常验收。
- 所有资源来自扩展包、本地 Blob 或 Chrome `_favicon`，无远程运行时代码。
- 最终 `dist` 可直接加载和打包，设计稿中的主页、设置、编辑和新增明暗主题状态均有对应实现。
