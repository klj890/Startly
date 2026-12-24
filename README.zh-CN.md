# Startly

[English](./README.md) · **简体中文** · [日本語](./README.ja.md)

一个安静、本地优先的 Chrome 新标签页，集网页搜索、网站快捷方式、书签、背景与明暗主题于一体。

![Startly 深色新标签页](design/startly-search-dark.png)

## 功能

- **网页搜索**：支持 Google、Bing 和百度；`Enter` 当前页搜索，`⌘/Ctrl + Enter` 新标签页搜索。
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

- 快捷方式元数据、搜索引擎、主题和背景设置保存在 `chrome.storage.local`。
- 图标与上传的背景图片保存在 IndexedDB。
- 书签通过 Chrome 读取，Startly 不修改书签。
- 搜索关键词仅在你提交时发送给所选搜索引擎。
- 网站图标通过 Chrome 内置 `_favicon` 接口获取。

## 扩展权限

| 权限 | 用途 |
| --- | --- |
| `storage` | 本地保存快捷方式、搜索引擎、主题与背景设置 |
| `favicon` | 显示并持久化网站图标 |
| `topSites` | 手动导入 Chrome 常用网站 |
| `bookmarks` | 展示和搜索书签栏；Startly 不编辑书签 |

不申请 `tabs`、主机权限或无限存储权限。`chrome.tabs.create()` 只打开 URL，不需要 `tabs` 权限。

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
src/storage/            Chrome Storage 与 IndexedDB 持久化
src/shared/             校验、图片处理和 Object URL 工具
src/styles/             主题变量与组件样式
newtab.html             扩展页面与原生 UI 元素
design/                 UI 原型与截图
docs/                   设计与实施文档
```

## 文档

- [设计说明](docs/superpowers/specs/2026-12-23-startly-newtab-design.md)
- [实施计划](docs/superpowers/plans/2026-12-23-startly-newtab.md)
- [Chrome Web Store 发布准备](CHROMEWEBSTORE.md)
