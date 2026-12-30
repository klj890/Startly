# Startly

[English](./README.md) · **简体中文** · [日本語](./README.ja.md)

一个安静、本地优先的 Chrome 新标签页，集网页搜索、网站快捷方式、书签、背景与明暗主题于一体。

![Startly 深色新标签页](design/startly-search-dark.png)

## 功能

- **网页搜索**：支持 Google、Bing 和百度；`Enter` 当前页搜索，`⌘/Ctrl + Enter` 新标签页搜索。
- **本地最近搜索**：默认开启，最多保存 10 条到 `chrome.storage.local`，自动去重并跨 Startly 标签页同步；支持单条删除和全部清除。关闭“保存最近搜索”只停止记录新关键词，不清除已有记录。无痕模式不持久化最近搜索。
- **可选联网搜索建议**：默认关闭，需在设置中主动开启“联网搜索建议”并授权可选主机权限后才会启用，仅在使用 Google 引擎时生效。开启后输入内容会在正式提交前发送给 Google 获取联想词；关闭会取消在途请求、清空内存缓存并撤销可选权限。无痕模式不请求预测。
- **快捷加入收藏**：点击工具栏 Startly 图标或按 `Alt+Shift+S`（若与系统或其他扩展快捷键冲突，可在 `chrome://extensions/shortcuts` 中自定义）打开轻量弹窗，将当前网页追加到新标签页收藏列表末尾，自动抓取并更新本地图标，且实时同步到已打开的新标签页。已收藏页面支持修改名称（保留现有自定义或已缓存图标，仅在点击“更新图标”时替换）、一键更新图标或移出收藏。
- **网站快捷方式**：支持新增、编辑、删除、拖拽排序、键盘排序，最多保存 100 个网站。
- **持久化图标**：通过 Chrome 图标服务获取，压缩后存入 IndexedDB，也支持手动上传图标。
- **书签快捷访问**：在弹层中展示书签栏，支持文件夹导航、范围内搜索、实时更新和书签管理器入口。Startly 只读取书签。
- **常用网站导入**：手动导入 Chrome 原新标签页的常用网站，并按 URL 去重。
- **自定义背景**：内置 6 款背景，支持本地图片上传、填充方式和遮罩强度。
- **外观模式**：浅色、深色和跟随系统。
- **本地持久化**：元数据存入 `chrome.storage.local`，图标和背景 Blob 存入 IndexedDB。

## 截图

| 浅色主题 | 搜索引擎菜单 |
| --- | --- |
| ![浅色主题](design/startly-search-light.png) | ![搜索引擎菜单](design/startly-search-picker.png) |

[移动端布局](design/startly-search-mobile.png) · [设置面板](design/startly-dark-settings.png) · [快捷方式编辑](design/startly-edit.png)

## 环境要求

- Google Chrome **135 或更新版本**
- 从源码构建需要 Node.js **22.12 或更新版本**

## 从源码安装

```bash
npm ci
npm run build
```

1. 在 Chrome 中打开 `chrome://extensions`。
2. 开启**开发者模式**。
3. 点击**加载已解压的扩展程序**。
4. 选择生成的 `dist/` 目录。
5. 打开新标签页。修改源码后，重新执行 `npm run build`，并在 Startly 扩展卡片上点击**重新加载**。

仓库不包含你的浏览器快捷方式、书签、图标、背景或设置，这些数据只存在于你的浏览器配置中。

## 使用方法

| 操作 | 方法 |
| --- | --- |
| 搜索网页 | 输入关键词，按 `Enter` 或点击箭头按钮 |
| 新标签页搜索 | macOS 按 `⌘ + Enter`，Windows/Linux 按 `Ctrl + Enter` |
| 切换搜索引擎 | 使用搜索栏右侧的引擎选择器 |
| 展开历史/建议面板 | 聚焦搜索框（空输入只显示本地最近搜索，不发预测请求） |
| 在建议或历史中移动 | 按 `ArrowDown` / `ArrowUp` 循环移动（输入法组合期间不拦截） |
| 搜索选中项 | 按 `Enter`（`⌘/Ctrl + Enter` 在新标签页打开） |
| 删除单条最近搜索 | 点击该条的删除按钮，或高亮该条后按 `Delete` |
| 清除全部最近搜索 | 点击面板中的**全部清除**，或点击**设置 → 搜索 → 清除最近搜索** |
| 收起面板但不搜索 | 按 `Esc`（保留输入文字与焦点）或 `Tab`（收起面板并移动焦点） |
| 开关最近搜索或联网建议 | 打开**设置 → 搜索**，切换**保存最近搜索**或**联网搜索建议** |
| 快捷收藏当前页面 | 点击工具栏 Startly 图标或按 `Alt+Shift+S`（可在 `chrome://extensions/shortcuts` 修改），确认名称后按 `Enter` 加入 |
| 添加网站 | 点击**添加网站** |
| 编辑或删除网站 | 点击卡片上的 `···` 按钮 |
| 调整网站顺序 | 开启快捷方式管理后拖拽，或使用编辑器中的前移/后移 |
| 打开书签 | 点击顶栏书签图标 |
| 新标签页打开书签 | 按住 `⌘` 点击书签 |
| 导入 Chrome 常用网站 | 设置 → 原新标签页 → 同步默认标签收藏 |
| 修改主题或背景 | 点击顶栏设置图标 |

书签弹层当前展示**书签栏**。可通过**打开书签管理器**访问“其他书签”和“移动设备书签”。

## 隐私与网络访问

Startly 没有账号、分析统计、后端、远程配置或远程运行时代码。

- 快捷方式元数据、搜索引擎、主题、搜索开关和背景设置保存在 `chrome.storage.local`；开启最近搜索时，最多 10 条历史记录（`startly.search-history`）也保存在其中。
- 图标与上传的背景图片保存在 IndexedDB。
- 书签通过 Chrome 读取，Startly 不修改书签。
- 默认（联网搜索建议关闭）时，搜索关键词仅在你正式提交时发送给所选搜索引擎。
- 若你主动开启“联网搜索建议”并授予权限，输入内容（去除首尾空格后至少 2 个字符，300ms 防抖）会在**正式提交搜索前**发送至 `https://suggestqueries.google.com/complete/search`（Google 服务器）。请求不携带 Cookie、不发送 Referer，不使用 JSONP、远程脚本或第三方 API 密钥。
- 联网搜索建议**不会同步你的 Google 账号搜索历史**；清除最近搜索只删除 Startly 本地保存的记录，**不会清除 Chrome 浏览器历史记录，也不会删除 Google 账号中的搜索活动记录**。
- 关闭联网搜索建议会取消在途请求、清空预测内存缓存并移除可选主机权限。无痕窗口既不读写持久化历史，也不请求预测。输入法组合期间不发送远程预测请求。
- 网站图标通过 Chrome 内置 `_favicon` 接口获取。

## 扩展权限

| 权限 | 用途 |
| --- | --- |
| `storage` | 本地保存快捷方式、搜索引擎、主题、搜索设置、本地最近搜索与背景设置 |
| `favicon` | 显示并持久化网站图标 |
| `topSites` | 手动导入 Chrome 常用网站 |
| `bookmarks` | 展示和搜索书签栏；Startly 不编辑书签 |
| `activeTab` | 用户打开收藏弹窗时读取当前标签页标题、网址及内联图标预览，用于快捷加入新标签页收藏 |
| `https://suggestqueries.google.com/*`（可选主机权限，optional host permission） | 仅在用户主动开启“联网搜索建议”后请求，用于获取 Google 联想建议；关闭开关时撤销该权限 |

不申请必需的主机权限、`tabs`、`history`、`contextMenus` 或无限存储权限（`https://suggestqueries.google.com/*` 仅为默认未授予的可选权限）。`chrome.tabs.create()` 只打开 URL，不需要 `tabs` 权限。

## 开发

```bash
npm run dev      # 静态布局开发服务器
npm run build    # TypeScript 检查与生产扩展构建
npm run preview  # 预览生产 Web 构建
```

完整 Chrome API 行为必须将 `dist/` 加载为未打包扩展后验证，开发服务器仅用于静态布局检查。

### 项目结构

```text
public/                 Manifest、图标和内置背景
src/features/           搜索、书签、快捷方式、主题和背景
src/newtab/             应用入口与模块组合
src/popup/              快捷收藏弹窗入口
src/storage/            Chrome Storage 与 IndexedDB 持久化
src/shared/             校验、图片处理、Favicon 和 Object URL 工具
src/styles/             主题变量与组件样式
newtab.html             扩展新标签页与原生 UI 元素
popup.html              工具栏快捷收藏弹窗
design/                 UI 原型与截图
docs/                   设计与实施文档
```

## 文档

- [设计说明](docs/superpowers/specs/2026-12-23-startly-newtab-design.md)
- [实施计划](docs/superpowers/plans/2026-12-23-startly-newtab.md)
- [搜索历史与预测实施计划](docs/superpowers/plans/2026-12-25-search-history-suggestions.md)
- [Chrome Web Store 发布准备](CHROMEWEBSTORE.md)
