# Cella 仓内官方内置样式包接线指南

仅当你在 **Cella 主仓库源码内** 开发官方内置样式包（`src/styles/<type>/<variant>/`）时读取本文件；外部独立 `.cstyle` 样式包无需执行本文件步骤。

---

## 1. 目录 7 件套（不可建 `_shared/` 跨包复用）

静态门禁 **G3** 严禁任意两个样式包目录横向互引（即使同属 `src/styles/sticky-note/`）。每款官方卡面必须是完全独立的子目录：

```text
src/styles/<targetType>/<variant>/
├── manifest.json     # packId: "official/<targetType>-<variant>"；仅 default/ 含 nodeIdentity
├── Card.tsx          # 仅允许 `import type` 对应能力包，严禁运行时值导入、window.cella 与 Shadow DOM
├── style.css         # 经 `import cssText from './style.css?raw'` 注入，由宿主做 @scope 隔离
├── preview.svg       # 经 `import previewUrl from './preview.svg?url&no-inline'` 导入（严禁内联成 data:image/svg+xml！）
├── messages.ts       # 导出 `{ 'zh-Hans': { ... }, en: { ... } }`，不写进主应用 i18n/index.ts
├── index.ts          # 冻结导出 BuiltinStylePackRegistration（manifest / Card / [FocusView] / [SidebarView] / cssText / previewUrl / messages / fallbackMessages）
└── Card.test.tsx     # 独立组件单测（覆盖静默/选中/编辑、manifest 校验、previewUrl 非 data URI）
```

### 关键细节提醒
- **`preview.svg` 导入写法**：必须写成 `import previewUrl from './preview.svg?url&no-inline'`。如果漏写 `?url&no-inline`，Vite 会把 `< 4KB` 的 SVG 内联为 `data:image/svg+xml`，触发安全红线与门禁失败。
- **扩展视图**：若该卡面声明了 `manifest.views.focus` / `sidebar`，同目录新增 `FocusView.tsx` / `SidebarView.tsx`（及单测）并挂在 `index.ts` 导出对象上。
- **第三方视觉灵感致谢**：若 CSS 动效或质感借鉴了外部开源项目，需在 CSS 文件头保留原始许可与版权行，并在 `scripts/thirdPartyNotices.mjs::VENDORED_SOURCES` 登记（同步 `scripts/thirdPartyNotices.test.mjs`）。

---

## 2. 最小改动清单（宿主零业务 `type` 硬编码）

### 场景 A：为已有节点新增扩展卡面（`isDefault: false`）— 仅改 2 个生产文件
1. **`src/shared/canvasProductionRegistry.ts`**：
   - 顶部静态导入 `../styles/<type>/<variant>/manifest.json`（只引 JSON，零 `Card.tsx`）。
   - 在 `PRODUCTION_BUILTIN_STYLE_MANIFESTS` 追加：
     ```ts
     Object.freeze({
       manifest: validateExtendedBuiltinManifest(rawXxxManifest),
       isDefault: false
     })
     ```
2. **`src/renderer/src/canvas/productionRegistry.ts`**：
   - 顶部导入 `../../../styles/<type>/<variant>` 中的导出对象。
   - 在 `PRODUCTION_BUILTIN_STYLE_PACKS` 追加：
     ```ts
     Object.freeze({
       pack: xxxStylePack as AnyBuiltinStylePackRegistration,
       isDefault: false
     })
     ```

### 场景 B：为全新节点新增默认兜底卡面（`default/`，`isDefault: true`）— 共改 3 个生产文件
- 除场景 A 的两处外（默认包无需在 `canvasProductionRegistry.ts` 扩展区重复登记），先将 `default/manifest.json` 加入 **`src/shared/canvasNodeIdentity.ts`** 的 `PRODUCTION_DEFAULT_STYLE_MANIFESTS`（`canvasProductionRegistry.ts` 会自动展开并标记 `isDefault: true`）。

> **不需要改**：`src/main/canvas/productionRegistry.ts`（自动透传）、`NodeShell`、`CanvasSurface`、工具条、卡面选择器、`src/renderer/src/i18n/index.ts`、`electron.vite.config.ts`、`tsconfig*.json`。

---

## 3. 同步单测与验收命令

新增官方卡面后，同步以下既有测试文件中的数量/列表断言，并执行验证：

1. `src/main/canvas/productionRegistry.test.ts`（更新 `PRODUCTION_BUILTIN_STYLE_PACKS` 长度、枚举及闭包检查）
2. `src/renderer/src/canvas/productionRegistry.test.ts`（更新总数、`hasBuiltinPack` 与 `listBuiltinPacks('<type>')`）
3. 若为便签卡面，同步 `e2e/canvas-add-panel-card-face-sticky.spec.ts` 中的卡面列表断言。

```bash
pnpm lint && pnpm typecheck
pnpm exec vitest run src/styles/<type>/<variant> tests/architecture/g3-style-boundary tests/architecture/g6-registry-and-identity src/main/canvas/productionRegistry.test.ts src/renderer/src/canvas/productionRegistry.test.ts
```
