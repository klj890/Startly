# Chrome Web Store Listing — Startly

> Last Updated: 2026-12-25

## Store Listing

**Extension Name** [REQUIRED]

Startly

**Short Description** [REQUIRED]

将网页搜索、常用网站、网站图标、书签栏和自定义背景集中到一个支持明暗主题的新标签页。

**Detailed Description** [REQUIRED]

Startly 将你的新标签页变成安静、清晰的个人起点。

通过 Google、Bing 或百度快速搜索网页；保存常用网站并保留网站图标，自由调整顺序；在任意网页点击工具栏 Startly 图标或按 `Alt+Shift+S` 打开轻量收藏弹窗，快捷将当前页面追加到新标签页快捷方式末尾并自动同步（修改名称时保留已有自定义图标，可按需手动更新图标）；直接浏览和搜索 Chrome 书签栏，快速进入文件夹或打开书签管理器；选择内置背景或上传自己的图片，并调整填充方式与遮罩；使用浅色、深色或跟随系统的外观。

搜索栏提供本地最近搜索（默认开启，最多 10 条，支持单条删除和全部清除，可跨标签页同步）和可选的 Google 联网搜索建议（默认关闭，仅在设置中主动授权可选主机权限后启用，且仅在搜索引擎为 Google 时生效）。开启联网搜索建议后，你输入的内容会在正式提交搜索前发送给 Google 以获取联想词；关闭开关会取消请求、清空内存缓存并撤销该可选权限。联网搜索建议不会同步你的 Google 账号搜索历史，清除最近搜索只会删除 Startly 本地保存的记录，不会影响浏览器历史记录或 Google 账号中的数据。无痕模式下不持久化最近搜索，也不请求联网搜索建议。

打开新标签页即可使用。点击顶栏书签按钮浏览书签，点击设置按钮导入常用网站、调整搜索历史与建议开关或调整外观。

快捷方式、最近搜索记录、图标、背景和设置保存在本地；通过工具栏收藏弹窗保存时，仅在用户主动打开弹窗并点击保存后，才读取并将当前标签页的网址与标题保存在本地 `chrome.storage.local`（不后台读取浏览记录）。书签仅用于读取和展示，扩展不会修改或删除书签。

**Category** [REQUIRED]

Productivity

**Single Purpose** [REQUIRED]

提供一个包含网站快捷方式（含工具栏快捷收藏当前网页弹窗）和书签栏访问的可自定义新标签页。

**Primary Language** [REQUIRED]

中文（简体）

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `public/icons/startly-128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 or 640×400 | 🟡 Needs update | `design/startly-home.png` |
| Screenshot 2 [RECOMMENDED] | 1280×800 or 640×400 | 🟡 Needs update | `design/startly-settings.png` |
| Screenshot 3 [RECOMMENDED] | 1280×800 or 640×400 | ⬜ Not created | 书签面板截图 |
| Screenshot 4 | 1280×800 or 640×400 | ⬜ Not created | |
| Screenshot 5 | 1280×800 or 640×400 | ⬜ Not created | |
| Small Promo Tile [RECOMMENDED] | 440×280 | ⬜ Not created | |
| Marquee Promo Tile | 1400×560 | ⬜ Not created | |

### Screenshot Notes

发布前截取最终版本的主页、设置面板和书签面板，确保尺寸符合要求，并展示明暗主题与书签目录。

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `storage` | permissions | 在用户本机保存网站快捷方式、主题和背景设置，使刷新或重启后仍可恢复。 |
| `favicon` | permissions | 读取用户已保存网站的图标，用于快捷方式和书签列表显示。 |
| `topSites` | permissions | 用户主动点击同步时读取 Chrome 常用网站，导入为新标签页快捷方式。 |
| `bookmarks` | permissions | 用户打开书签面板时读取并展示书签栏，支持目录导航和搜索；不修改或删除书签。 |
| `activeTab` | permissions | 仅在用户点击工具栏图标或按下 `Alt+Shift+S` 打开收藏弹窗时读取当前标签页标题、网址与内联图标，用于快捷加入新标签页收藏。不申请 `tabs`、`history`、`contextMenus` 或宽泛主机权限。 |
| `https://suggestqueries.google.com/*` | optional_host_permissions | 仅在用户主动开启“联网搜索建议”时请求，用于向 Google 获取输入联想建议；关闭功能时撤销该权限。 |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No（开发者不收集、不接收、不存储任何用户数据；扩展无自有服务器、无分析统计。）

补充说明（供后台 Privacy practices 勾选参考）：

- 默认配置下（本地最近搜索开启、联网搜索建议关闭），所有搜索词仅在你按 Enter 提交时发送给你所选的搜索引擎（Google、Bing 或百度），最近搜索只保存在本机 `chrome.storage.local`。
- 若用户主动开启“联网搜索建议”，输入过程中的文本（达到 2 个字符后）会在正式提交前发送至 `https://suggestqueries.google.com/complete/search`（Google 服务器），请求不携带 Cookie、不发送 Referer。由于这涉及向第三方（Google）传输用户输入的搜索内容，发布时请在 Chrome Web Store 后台如实勾选相应的数据类别（如 **Web history** 或 **User generated content**，按后台最新定义核对），传输目的仅为提供搜索联想功能。
- 本地最近搜索记录和清除操作完全在本地完成：清除只影响 Startly 的本地记录，不修改 Chrome 浏览器历史，也不会删除或同步 Google 账号（我的活动记录）中的搜索记录。
- 工具栏收藏弹窗依赖 `activeTab` 权限，仅在用户打开弹窗时读取当前标签页的标题、网址和内联图标预览；用户点击保存后，网址与标题仅写入本机 `chrome.storage.local`，不会上传或后台读取浏览历史。

### Data Use Certification

- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL** [REQUIRED]

待发布前填写公开可访问的隐私政策地址。

## Distribution

**Visibility**: 待确定
**Regions**: 待确定

## Developer Info

**Publisher Name** [REQUIRED]

待填写

**Contact Email** [REQUIRED]

待填写

**Support URL / Email** [RECOMMENDED]

待填写

**Homepage URL** [RECOMMENDED]

待填写

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 0.4.1 | 2026-12-25 | 修复 Google 联网搜索建议因返回条数超过 8 条被整份丢弃而不显示的问题，现校验全部条目后截取前 8 条展示。 | Draft |
| 0.4.0 | 2026-12-25 | 新增本地最近搜索（默认开启、最多 10 条、单删与全清、跨标签页同步）和可选 Google 联网搜索建议（默认关闭、显式授权可选主机权限、无痕不预测）。 | Draft |
| 0.3.1 | 2026-12-23 | 优化搜索栏尺寸、焦点样式和主题化搜索引擎菜单。 | Draft |
| 0.3.0 | 2026-12-23 | 增加网页搜索栏，支持 Google、Bing、百度及新标签页搜索。 | Draft |
| 0.2.1 | 2026-12-23 | 修复部分 Chrome 配置中书签栏根目录识别失败的问题。 | Draft |
| 0.2.0 | 2026-12-23 | 增加书签栏快捷访问、文件夹导航、搜索和书签管理器入口。 | Draft |
| 0.1.3 | 2026-12-23 | 网站快捷方式、图标、自定义背景和明暗主题。 | Draft |

## Review Notes

### Known Issues / Limitations

仅支持现代 Chrome；书签面板只读，搜索范围限定为书签栏及其子目录。联网搜索建议仅在使用 Google 引擎时可用，需审核员在设置中主动开启并批准 `https://suggestqueries.google.com/*` 可选权限。

### Rejection History

无。
