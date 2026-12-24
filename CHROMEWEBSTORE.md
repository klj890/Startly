# Chrome Web Store Listing — Startly

> Last Updated: 2026-12-23

## Store Listing

**Extension Name** [REQUIRED]

Startly

**Short Description** [REQUIRED]

将网页搜索、常用网站、网站图标、书签栏和自定义背景集中到一个支持明暗主题的新标签页。

**Detailed Description** [REQUIRED]

Startly 将你的新标签页变成安静、清晰的个人起点。

通过 Google、Bing 或百度快速搜索网页；保存常用网站并保留网站图标，自由调整顺序；直接浏览和搜索 Chrome 书签栏，快速进入文件夹或打开书签管理器；选择内置背景或上传自己的图片，并调整填充方式与遮罩；使用浅色、深色或跟随系统的外观。

打开新标签页即可使用。点击顶栏书签按钮浏览书签，点击设置按钮导入常用网站或调整外观。

快捷方式、图标、背景和设置保存在本地。书签仅用于读取和展示，扩展不会修改或删除书签。

**Category** [REQUIRED]

Productivity

**Single Purpose** [REQUIRED]

提供一个包含网站快捷方式和书签栏访问的可自定义新标签页。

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

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No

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
| 0.3.1 | 2026-12-23 | 优化搜索栏尺寸、焦点样式和主题化搜索引擎菜单。 | Draft |
| 0.3.0 | 2026-12-23 | 增加网页搜索栏，支持 Google、Bing、百度及新标签页搜索。 | Draft |
| 0.2.1 | 2026-12-23 | 修复部分 Chrome 配置中书签栏根目录识别失败的问题。 | Draft |
| 0.2.0 | 2026-12-23 | 增加书签栏快捷访问、文件夹导航、搜索和书签管理器入口。 | Draft |
| 0.1.3 | 2026-12-23 | 网站快捷方式、图标、自定义背景和明暗主题。 | Draft |

## Review Notes

### Known Issues / Limitations

仅支持现代 Chrome；书签面板只读，搜索范围限定为书签栏及其子目录。

### Rejection History

无。
