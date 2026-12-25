# Startly 搜索历史与预测实施计划

**Spec:** 用户在 2026-12-25 批准的“安全的落地方案”（本地历史默认开启、联网预测显式授权）。

**目标：** 在保持 Startly 本地优先的前提下，增加最多 10 条本地最近搜索，以及用户主动授权后才启用的 Google 输入预测。

## Global Constraints

- 不申请 `history`、`cookies`、`tabs` 或全站主机权限；只增加 `https://suggestqueries.google.com/*` 可选主机权限。
- 本地历史仅在正式提交时保存，最多 10 条，去重，支持单条和全部清除；使用 `navigator.locks` 串行化跨标签页读写。
- 预测默认关闭；用户手势中先请求权限，验证成功后才保存启用状态，失败必须回滚。
- 仅 Google 引擎启用预测；输入至少 2 字符，300ms 防抖，单请求、3 秒超时、失败暂停 60 秒，不自动重试。
- 请求使用 `credentials: 'omit'`、`referrerPolicy: 'no-referrer'`、`cache: 'no-store'`；不使用 JSONP、远程脚本或第三方 API 密钥。
- 响应限制 64KB，最多 8 条，每条最长 200 字符；所有历史与预测文本通过 `textContent` 渲染，禁止 `innerHTML`。
- 输入变化、切换引擎、关闭预测、撤销权限、提交、Esc 和 pagehide 必须使旧请求失效。
- 无痕上下文不读写历史、不请求预测。日志不得记录关键词或完整请求 URL。
- 不新增永久测试脚手架；使用 `npm run build`、临时针对性脚本和真实 Chrome 验收，临时文件完成后删除。
- 完成后更新多语言 README、设计文档、CHROMEWEBSTORE 和版本至 0.4.0。未经用户明确要求，不推送或合并。

## Task 1：本地搜索历史与安全存储

**Files:** `src/types.ts`、`src/shared/validation.ts`、`src/features/search/search-history.ts`

- 设置新增 `searchHistoryEnabled: true`、`searchSuggestionsEnabled: false`，旧数据和非法值回退默认。
- 历史记录结构 `{ id, query, lastUsedAt }`，存储键 `startly.search-history`。
- 实现初始化校验、正式提交去重、最多 10 条、单条删除、全部清除、跨标签页同步与锁。
- 存储不可用时回退页面内存；无痕上下文不读写持久化数据。
- 修复并验证空查询、超长、损坏记录、重复提交和存储失败。
- 运行 `npm run build` 和针对性临时检查，提交本任务改动并写报告。

## Task 2：可选授权与预测请求服务

**Files:** `public/manifest.json`、`src/features/search/search-suggestions.ts`

- 可选主机权限为 `https://suggestqueries.google.com/*`。
- 权限请求必须直接发生在用户点击事件的最开始；拒绝、取消、保存失败均不得启用。
- 启动时校验设置与权限一致性；撤销权限时停止请求并关闭设置。
- 实现 300ms 所需的服务接口、请求取消、代次校验、3 秒超时、60 秒失败冷却、20 组内存缓存。
- 请求不携带 Cookie，使用 no-referrer/no-store；解析限制 64KB/8 条/200 字符，日志不含关键词。
- 运行构建与针对性模拟检查，提交本任务改动并写报告。

## Task 3：建议面板、设置控件与搜索整合

**Files:** `newtab.html`、`src/styles/search.css`、`src/styles/components.css`、`src/features/search/search-controls.ts`、`src/features/search/search.ts`、`src/newtab/main.ts`

- 设置增加“保存最近搜索”（默认开启）、“联网搜索建议”（默认关闭）和“清除最近搜索”。
- 搜索框支持本地历史、远程预测分组、单条删除、全部清除；聚焦空输入仅显示历史。
- 上下键、Enter、Esc、Tab、鼠标/触控和 `aria-expanded`/`aria-activedescendant` 可访问。
- 正式提交时先保存历史再导航；保存失败不阻断搜索。
- 输入变化、切换引擎、关闭预测、撤销权限、提交、Esc、pagehide 时取消旧请求。
- 明暗主题和 390px 布局正常；提交失败、历史失败、预测失败均不破坏现有搜索。
- 运行构建与真实浏览器基础检查，提交本任务改动并写报告。

## Task 4：版本、文档与发布隐私说明

**Files:** `package.json`、`package-lock.json`、`public/manifest.json`、`CHROMEWEBSTORE.md`、`README.md`、`README.zh-CN.md`、`README.ja.md`、相关设计文档

- 版本升至 0.4.0，文档说明历史、预测、快捷键、权限和清除行为。
- 明确开启预测后输入会在正式提交前发送给 Google；本地历史最多 10 条，可删除。
- 更新权限表和隐私/数据使用说明，不声称同步 Google 账号历史。
- 运行文档链接检查与构建，提交本任务改动并写报告。

## Task 5：综合安全与真实浏览器验收

由独立 tester 执行，不修改生产代码，输出报告：

- 正常流：本地历史、去重、10 条上限、删除、清空、持久化、跨标签页。
- 权限：拒绝、接受、撤销、保存失败、启动时设置/权限不一致。
- 网络：未授权零请求、无 Cookie/Referrer、超时、403/429/500、非法/超大响应、60 秒冷却。
- 时序：慢 A 快 B、输入变化、切换引擎、关闭、提交、pagehide、IME。
- 破坏性输入：XSS 字符串、500/501 字符、非法 JSON、损坏存储、多标签页竞争。
- 环境：无痕行为、离线、存储失败、明暗主题、390px、键盘操作。
- 最终 `npm run build` 通过，临时文件和浏览器进程清理完毕。
