---
name: cella-style-pack
description: >-
  Develop, validate, and bundle Cella canvas node style packs (.cstyle external packs or
  built-in official faces). Use when creating a new card face, customizing a Cella node's
  visual skin, declaring manifest.json geometry/elevation/styleControls, implementing
  Card/FocusView/SidebarView on @cella/style-sdk, or packing and validating a .cstyle archive.
---

# Cella 节点样式包开发技能（`.cstyle` & 内置卡面）

本技能指导编程智能体按 Cella Clean-Slate vNext 规范（ADR-0236 / ADR-0244 / ADR-0246 / ADR-0247）端到端开发、预检并打包画布节点样式包。默认主路径为**外部独立 `.cstyle` 样式包**；若在 Cella 源码仓内开发官方内置卡面，走**内置分支**。

## 核心心智模型

- **能力包管数据与业务，样式包管视觉与交互手势**：样式包是无头能力包（`@cella/cap-<type>`）的纯表现客户端，通过 `CardProps` 读取只读 `vm`、`styleTint`、`styleProps`，通过 `commands.<tool>(...)` 提交业务变更，通过 `updateStyleProps(...)` 保存本包专属外观或私有 UI 态。
- **单包自包含**：每个样式包独立封闭，禁止横向导入其他样式包；外部 `.cstyle` 运行在物理断网的 `cella-style://` Dedicated Worker + `@cella/remote-tree` 沙箱中，零网络、零宿主 DOM、零权限。

---

## 开发工作流（按序执行，每步过关再进下一步）

### Step 1 · 锁定目标节点契约与包身份

1. 明确目标节点 `targetType`（kebab-case，如 `sticky-note`）、视觉主题、几何缩放模式（`free` / `aspect-locked` 等）、是否响应共享纸色 `style.tint`、以及是否需要扩展视图（`FocusView` / `SidebarView`）。
2. 读取目标节点的能力契约（只读 `vm` 字段、可用 `tools`、交互约定）：
   - 便签节点 → 读 [references/capabilities/sticky-note.md](references/capabilities/sticky-note.md)
   - 其他节点 → 查阅 `references/capabilities/<type>.md`；若尚未收录，先确认目标能力包的 `dataSchema`、`deriveViewModel` 与 `tools`（模板见 [references/capabilities/_template.md](references/capabilities/_template.md)）。
3. 确定唯一 `packId`（格式 `<scope>/<slug>`，全小写字母/数字/连字符）：
   - 外部 `.cstyle`：**必须**使用个人或组织 scope（如 `acme/polaroid-note`），严禁 `official/*` 与 `cella/*`。
   - Cella 仓内官方卡面：使用 `official/<type>-<variant>`，同时先读 [references/builtin-integration.md](references/builtin-integration.md)。

**完成判据**：已确认 `targetType`、`packId`、依赖的 `requiredTools` 清单、缩放形制与是否支持 `style.tint`。

---

### Step 2 · 初始化标准目录骨架

- **外部 `.cstyle`（推荐用脚手架）**：
  ```bash
  node scripts/init-pack.mjs <targetDir> --pack-id <scope/slug> --target-type <type> --name-zh "<中文名>" --name-en "<English Name>"
  ```
  也可直接参照最小可运行样板 [assets/starter-cstyle/](assets/starter-cstyle/manifest.json)。
- **仓内内置官方卡面**：在 `src/styles/<targetType>/<variant>/` 建立 7 件套（细则见 [references/builtin-integration.md](references/builtin-integration.md)）。

**完成判据**：目标目录已生成且仅包含合规的包内文件。

---

### Step 3 · 声明 `manifest.json`

读取 [references/manifest-and-controls.md](references/manifest-and-controls.md) 核对准确字段与白名单，完成 `manifest.json`：

- 写清 `manifestVersion: 1`、`packId`、`targetType`、`version`、`capabilityVersionRange`、`requiredTools`、`minAppVersion`、`minSdkVersion`、`name`（含 `zh-Hans` / `en`）、`preview`、`geometry`、`elevation`。
- 凡在 `styleControls` 或 `primaryActions` 中引用的 `tool` 名称，**必须**同步列入 `requiredTools`。
- 所有控件图标名**必须**取自 [references/manifest-and-controls.md](references/manifest-and-controls.md) 中的 68 枚 Hugeicons 白名单。
- 仅在真正需要卡面私有折叠/局部视图态时声明 `uiStateSchema`（单卡单包上限 16KB UTF-8）。
- 外部 `.cstyle` 严禁声明 `permissions`、`dataTemplate` 或 `nodeIdentity`。

**完成判据**：`manifest.json` 合法 JSON，所有工具、图标、控件绑定与目标节点契约一致。

---

### Step 4 · 实现组件、`style.css` 与多语种词典

读取 [references/sdk-and-sandbox.md](references/sdk-and-sandbox.md) 核对 `CardProps`、7 大受控原语、28 枚 `--cella-*` 令牌与 CSS 沙箱约束：

1. **组件入口**（外部包 `entry.tsx` / 内置包 `Card.tsx`）：
   - 外部包仅从 `react`、`react/jsx-runtime`、`@cella/style-sdk` 导入；具名导出 `export function Card(props: CardProps<...>)`。
   - 使用 28 枚公开 `--cella-*` 语义令牌和 `resolveStylePaletteColor(styleTint, 'fill' | 'content')`；绝不按 `isDark` 分支，自定义深浅背景色按相对亮度自适应墨色。
   - 卡片内可滚动/交互区域使用 `<ScrollArea>`、`<InteractiveSurface>` 或 `canvasGesture="nodrag" | "nowheel" | "both"` 隔离画布手势。
   - 若节点支持正文内联编辑（如便签 L2），完整接入 `isEditing`、`editTrigger`、`onRequestExitEdit`、`registerEditFlush` 与 CJK IME `isComposing` 守卫。
2. **扩展视图（仅当 `manifest.views.focus` 或 `sidebar` 为 `true` 时）**：
   - 先读 [references/extended-views.md](references/extended-views.md)，使用 `<FocusLayout>` / `<SidebarLayout>` 软骨架并导出 `FocusView` / `SidebarView`。
   - 若仅定制画布小卡面，**省略 `views` 字段即可**，宿主会自动回落到官方 `default` 包的聚焦/侧栏视图。
3. **样式表 `style.css`**：
   - 仅写局部类选择器与 `@keyframes`/`@media`；严禁 `html`/`body`/`:root`/`:host`、`@import`、`@layer`、`@scope`、`@property`、远程 URL 与 `data:image/svg+xml`。
   - 阴影使用 `--cella-shadow-card` / `--cella-drop-shadow-card`（及 `-drag`），并确保与 `manifest.elevation` 匹配（异形轮廓/纸感投影选 `"custom"`）。
4. **多语种词典与预览图**：
   - 外部包在 `messages/zh-Hans.json`、`messages/en.json` 中补齐所有 `labelKey` 与界面文案（内置包用 `messages.ts`）。
   - 提供干净准确的 `preview.svg`（或 `.png`/`.webp`），真实反映卡面视觉特征；不含 `<script>`、外链或事件属性。

**完成判据**：组件、CSS、多语种键与预览图全部落盘，且无任何未定义文案键或沙箱违规写法。

---

### Step 5 · 静态预检（必过红绿门禁）

执行技能包自带的零依赖静态预检脚本：

```bash
node scripts/validate-pack.mjs <packDir>
```

（若校验的是 Cella 仓内官方样式包，追加 `--builtin` 参数。）

逐条修复所有 `ERROR` 并审阅 `WARN`，**直到脚本输出 `PASS` 且退出码为 `0`**。

**完成判据**：`validate-pack.mjs` 返回退出码 `0`（零 `ERROR`）。

---

### Step 6 · 打包交付或仓内接线

- **外部 `.cstyle` 打包**：
  ```bash
  node scripts/pack.mjs <packDir> -o <outFile.cstyle>
  ```
  脚本会自动定位本地 Cella 仓库（可通过 `--cella-root <path>` 或环境变量 `CELLA_REPO` 指定）并调用权威打包器 `scripts/pack-cstyle.mjs` 执行 `esbuild + lightningcss + DOMPurify` 全量编译打包与 DX 检查。若当前环境无 Cella 源码仓，先确保 Step 5 零错误并按输出指引交付源码目录。
- **仓内官方样式包**：按 [references/builtin-integration.md](references/builtin-integration.md) 完成 2 处（默认包 3 处）注册表登记、同步单测并运行 G3/G6 门禁与组件测试。

**完成判据**：外部包成功产出 `.cstyle` 归档（或仓内包通过 `lint`、`typecheck` 与相关单测/门禁）。

---

## 必须守住的 6 条硬护栏

1. **纯净沙箱边界**：外部 `.cstyle` 仅导入 `react` / `react/jsx-runtime` / `@cella/style-sdk`；绝不触碰 `window`、`document`、`fetch`、`WebSocket`、`localStorage`、`eval`、动态 `import()`。
2. **零 Shadow DOM & 零内联 SVG Data URI**：全路径严禁 `attachShadow` 与 `data:image/svg+xml`；内置包导入 `preview.svg` 必须带 `?url&no-inline`。
3. **不自造宿主外围 UI**：标题栏、选框、缩放把手、右侧工具条与聚焦/侧栏外框 `[✕]` 均由 L4 宿主提供，样式包只画卡面/视图主体。
4. **状态不串槽**：业务数据经 `commands` 写 `node.data`；共享主色经 `binding: { target: 'tint' }` 写 `node.style.tint`；本包外观/UI 态经 `updateStyleProps` 写 `style.props[packId]`；严禁自建撤销栈。
5. **不硬编码明暗色与 `isDark`**：常规界面绑定 28 枚 `--cella-*` 令牌；固定物理材质（如纸张/墨水屏）走独立局部配色，不读取宿主主题模式。
6. **配额硬限**：压缩包 ≤ 5MB、解压总量 ≤ 15MB、文件数 ≤ 100、编译后 `entry.mjs` ≤ 512KB、`style.css` ≤ 256KB、`manifest.json` ≤ 64KB、单资产 ≤ 2MB。
