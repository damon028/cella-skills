# 目标节点能力契约：便签（`sticky-note`）

对应能力包：`@cella/cap-sticky-note`（`src/capabilities/sticky-note/`）  
开放外部 `.cstyle`：`true`（支持自由换皮）  
扩展视图：无（`views` 省略，不设聚焦视图与侧栏视图）

---

## 1. 契约版本与必备工具

- `targetType`：`"sticky-note"`
- `capabilityVersionRange`：`^1.0.0`
- `requiredTools`：`["setText", "updateTypography"]`

---

## 2. 只读视图模型 `StickyNoteViewModel`（`props.vm`）

```ts
export interface StickyNoteViewModel {
  readonly text: string                         // 便签纯文本正文（保留 \n 换行）
  readonly fontSize: number                     // 整型像素 [12..40]，默认 14
  readonly lineHeight: number                   // 常规卡面固定 1.45
  readonly textAlign: 'left' | 'center' | 'right'      // 默认 'center'
  readonly verticalAlign: 'top' | 'middle' | 'bottom'  // 默认 'middle'
  readonly isEmpty: boolean                     // text.trim().length === 0
  readonly lineCount: number                    // 逻辑行数（空串为 0，否则 1 + 换行数）
}
```

---

## 3. 可调用工具 `props.commands`

| 工具名 | 入参 | 语义 |
|---|---|---|
| `setText` | `{ text: string }` | 全量替换便签纯文本正文（保留排版与未知扩展字段） |
| `updateTypography` | `{ fontSize?: number; textAlign?: 'left' \| 'center' \| 'right'; verticalAlign?: 'top' \| 'middle' \| 'bottom' }` | 原子更新一项或多项排版属性；`fontSize` 自动夹紧并取整至 `[12, 40]` |

---

## 4. 纸色与 `styleControls` 约定

- **纸色存储位置**：跨纸感卡面共享的纸色存于 `node.style.tint`（经 `props.styleTint` 传入；默认时为 `undefined`，常规纸感卡面默认回落暖黄档位 `'3'`，经 `resolveStylePaletteColor(styleTint ?? '3', 'fill', defaultPaper)` 解析）。
- **两类卡面的 `styleControls` 声明**：
  - **可换纸色卡面**（如平整/卷角/手撕边）：声明 4 项——`tint`（`palette`, `table: "fill"`, `default: "3"`, `allowCustom: true`, `binding: { target: "tint", resetValue: "default", syncToolPrefs: true }`）+ `fontSize`（`slider`, `12..40`, `detent: 14`, `editableInput: true`, `binding: { target: "data", tool: "updateTypography", syncToolPrefs: true }`）+ `textAlign`（`segmented` 三图标）+ `verticalAlign`（`segmented` 三图标）。
  - **自带固定材质底色卡面**（如横线撕页/墨水屏）：**省略 `tint` 控件**，仅声明 `fontSize`、`textAlign`、`verticalAlign`。宿主自动隐藏工具条纸色按钮且无损保留原 `node.style.tint`。
- **深色自定义纸色墨色对比**：支持 `allowCustom: true` 时，按 `#hex` 相对亮度 `< 0.42` 自动切换浅色墨水，不依赖宿主 `isDark`。

---

## 5. 几何、海拔与 L2 正文编辑交互契约

- **固定框内滚动（绝不随文字自动长高）**：
  - 推荐 `defaultSize: { width: 188, height: 188 }`、`minSize: { width: 120, height: 120 }`；常规卡面 `resizeMode: "free"`，方形机身卡面可用 `resizeMode: "aspect-locked"` + `aspectRatio: 1`。
  - 全部纸感/异形投影便签建议声明 `"elevation": "custom"`。
- **三态交互**：
  - **静默态（`!isEditing`）**：只展示正文，超出卡面直接截断**不滚动**（不抢占画布滚轮）；可渲染柔和悬停微动效（悬停时不要显示文字提示）。
  - **编辑态（`isEditing === true`）**：在 `<ScrollArea orientation="vertical">` 内提供 `<textarea>`（加 `canvasGesture="both"` 或 `nodrag nopan`），超出框高时卡内滚动。
  - **退出与 IME 守卫**：
    - `Esc`（非 IME 组词期）提交草稿并调用 `onRequestExitEdit?.({ keepSelected: true, restoreCanvasFocus: true, isEmptyDraft })`；
    - `onBlur` 提交草稿并调用 `onRequestExitEdit?.({ keepSelected: false, restoreCanvasFocus: false, isEmptyDraft })`；
    - 通过 `registerEditFlush` 注册刷盘函数：若处于中文 IME `composing` 中，丢弃未确认 preedit 退回已确认 `vm.text`；否则提交最新 `draftText`。
    - 便签能力包声明了 `deleteWhenEmpty: false`，空便签退出编辑保留纯净纸面，不自动删除。
  - **外部同步**：当 `!isEditing` 或非组词态下 `vm.text` 因 Undo/Redo/MCP 变化时，将本地 `draftText` 同步为 `vm.text`。
