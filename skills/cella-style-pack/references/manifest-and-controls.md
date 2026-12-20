# `manifest.json` 规范、控件声明与图标白名单

权威来源：Cella `src/style-sdk/manifest.ts` 与 `src/style-sdk/iconNames.ts`（`manifestVersion: 1`，`STYLE_PACK_SDK_VERSION: "1.0.0"`）。根对象开启 `additionalProperties: false`，**任何未定义字段都会导致校验失败**。

---

## 1. 顶层字段清单

| 字段 | 必填 | 类型 / 约束 | 说明 |
|---|---|---|---|
| `manifestVersion` | 是 | `1` | 固定整型 `1` |
| `packId` | 是 | `^[a-z0-9][a-z0-9-]{0,31}/[a-z0-9][a-z0-9-]{0,47}$` | `<scope>/<slug>`；外部 `.cstyle` 严禁 `official/*` 与 `cella/*` |
| `targetType` | 是 | `^[a-z][a-z0-9-]*$`（≤ 64 字符） | 目标能力包类型（如 `"sticky-note"`） |
| `version` | 是 | SemVer 字符串 | 如 `"1.0.0"` |
| `capabilityVersionRange` | 是 | SemVer Range | 如 `"^1.0.0"` |
| `requiredTools` | 否 | `string[]` | 卡片、`styleControls` 与 `primaryActions` 调用的全部能力包工具名（必须写全） |
| `minAppVersion` | 是 | SemVer 字符串 | 如 `"1.0.0"` |
| `minSdkVersion` | 是 | SemVer 字符串 | 如 `"1.0.0"` |
| `name` | 是 | `string \| { [locale]: string }` | 推荐 `{ "zh-Hans": "...", "en": "..." }` |
| `description` | 否 | `LocalizedText` | 简短描述 |
| `author` / `license` | 否 | 非空字符串 | 作者与许可（如 `"MIT"`） |
| `preview` | 否 | `{ file: "preview.(svg\|png\|webp)", fit?: "cover" \| "contain" }` | 卡面画廊缩略图；推荐 `"fit": "contain"` |
| `nodeIdentity` | 仅内置 default | `{ displayName, icon, keywords? }` | **仅官方内置 `default/` 必配**；外部 `.cstyle` 与扩展卡面不写 |
| `headerMode` | 否 | `"follow-setting" \| "active-only" \| "none"` | 缺省 `"follow-setting"`；无框/手绘型可设为 `"none"` |
| `elevation` | 否 | `"none" \| "card" \| "custom"` | 缺省 `"none"`（见第 2 节） |
| `elevationRadius` | 否 | `"sm" \| "md" \| "lg"` | 仅 `elevation: "card"` 时生效，缺省 `"lg"` |
| `geometry` | 是 | `StaticGeometryDescriptor` | 尺寸与缩放模式（见第 3 节） |
| `views` | 否 | `{ focus?: boolean, sidebar?: boolean }` | 声明是否提供 `FocusView` / `SidebarView` |
| `primaryActions` | 否 | 最多 2 项 | 右侧工具条高频动作槽（`invoke` / `toggle` / `segmented`），工具必入 `requiredTools` |
| `styleControls` | 否 | `StyleControlDef[]` | 右侧工具条样式浮层控件（见第 4 节） |
| `uiStateSchema` | 否 | 轻量 JSON Schema 子集 | 卡面私有非撤销状态（单卡单包 ≤ 16KB UTF-8，见第 5 节） |

---

## 2. 海拔与投影边界（`elevation`，ADR-0247）

- `"none"`：无宿主阴影，内层安全边界锁死 `contain: layout style paint`。适合裸文字、纯线条或透明无框节点。
- `"card"`：由宿主 `StyleHostCard` 在安全边界外代绘统一 `--cella-shadow-card` / `--cella-shadow-card-drag` 阴影，圆角由 `elevationRadius`（`sm`/`md`/`lg`）指定。适合常规标准圆角卡片。
- `"custom"`：宿主放行 `overflow: clip; overflow-clip-margin: 64px` 异形投影出血位，由样式包在 `style.css` 自行绘制阴影（绑定 `--cella-shadow-card` 或 `--cella-drop-shadow-card` 及其 `-drag` 变体）。适合纸张卷角、撕边、贴纸、机身外壳等非矩形/自定义阴影卡面。

---

## 3. 几何与缩放模式（`geometry`）

```json
"geometry": {
  "defaultSize": { "width": 188, "height": 188 },
  "minSize": { "width": 120, "height": 120 },
  "maxSize": { "width": 600, "height": 600 },
  "aspectRatio": 1,
  "resizeMode": "free",
  "visibleBounds": "box"
}
```

- `resizeMode` 五档：
  - `"free"`：8 向自由缩放（四角 + 四边）。
  - `"aspect-locked"`：四角等比缩放；配合 `aspectRatio`（如 `1` 表示 1:1 正方形）使用，切入该卡面时宿主自动按最小变化夹紧尺寸。
  - `"width-only"`：仅左右边拉宽，高度由内容自适应。
  - `"proportional-and-width"`：四角等比 + 左右改宽（需配合 `dualResize`，主要用于无底纸文字节点）。
  - `"none"`：禁止缩放。
- `visibleBounds`（可选）：`"box"`（默认）或 `"inscribed-square"`。

---

## 4. 声明式 `styleControls`（7 种控件类型）

每项基础字段：`key`（`^[a-zA-Z][a-zA-Z0-9_-]*$`）、`labelKey`（指向词典键）、可选 `group`、可选 `when: { key, equals? | notEquals? | in? }`、可选 `binding`。

### `binding` 决定写入哪个分区
- **省略 `binding`**：写入本包命名空间 `node.style.props[packId][key]`（切卡面无损透传，进 Undo）。
- **`{ "target": "tint", "resetValue": "default", "syncToolPrefs": true }`**：仅 `type: "palette"` 可用；读写共享 `node.style.tint`，渲染在工具条独立色点槽位。
- **`{ "target": "data", "tool": "<toolName>", "dataKey"?: "<field>", "resetValue"?: null, "syncToolPrefs"?: true }`**：直绑能力包原子工具（`tool` 必须在 `requiredTools` 中），写入 `node.data` 并自动支持多选批量修改。

### 7 种控件定义速查
1. **`palette`**：`default`（`"1".."9"` 或 `#hex`）、可选 `table: "fill" | "content"`、可选 `options: string[]`、可选 `allowCustom: boolean`。
2. **`slider`**：`default`、`min`、`max`、可选 `step`、`unit`、`editableInput`、`inputMin`、`inputMax`、`detent`（吸附刻度）。
3. **`segmented`**：`default`、`options: [{ value, labelKey, icon? }]`（全部选项带白名单 `icon` 时在浮层渲染为纯图标分段）。
4. **`select`**：`default`、`options: [{ value, labelKey }]`。
5. **`toggle`**：`default: boolean`。
6. **`number`**：`default`、可选 `min`、`max`、`step`、`unit`。
7. **`status-action`**：`default: boolean`、`falseTextKey`、`trueTextKey`、`actionLabelKey`、`actionTool`、可选 `falseHintKey`、`layoutMetric: "width" | "height"`、`singleOnly: boolean`。

---

## 5. `uiStateSchema`（私有非撤销 UI 态）

用于保存折叠状态、本地滚动锚点、分栏展开等**不进右侧工具条、默认不进 Undo** 的本包私有态，经 `props.updateStyleProps(patch)` 写入，单卡单包 UTF-8 序列化严格 ≤ `16KB`：

```json
"uiStateSchema": {
  "type": "object",
  "properties": {
    "collapsed": { "type": "boolean", "default": false },
    "activeTab": { "type": "string", "enum": ["a", "b"], "default": "a" }
  },
  "additionalProperties": false
}
```

支持叶类型：`string`（`minLength`/`maxLength`/`enum`）、`number`/`integer`（`minimum`/`maximum`）、`boolean`，以及一层 `array`（`maxItems ≤ 500`）与 `object`。

---

## 6. 允许的 68 枚 Hugeicons 图标白名单

`manifest.json`（`nodeIdentity.icon`、`styleControls[].options[].icon`、`primaryActions[].icon`）以及组件中的 `<Icon name="..." />` **只能**使用以下精确名称：

- **操作与状态**：`Add01Icon` · `Remove01Icon` · `Cancel01Icon` · `Tick01Icon` · `Tick02Icon` · `Edit02Icon` · `Delete02Icon` · `Copy01Icon` · `Download01Icon` · `Upload01Icon` · `AiSearch01Icon` · `Settings01Icon` · `MoreHorizontalIcon` · `MoreVerticalIcon` · `RefreshIcon` · `FilterIcon` · `SparklesIcon` · `InformationCircleIcon` · `Alert02Icon` · `CheckmarkCircle02Icon` · `Maximize01Icon`
- **方向与布局**：`ArrowLeft01Icon` · `ArrowRight01Icon` · `ArrowUp01Icon` · `ArrowDown01Icon` · `GridViewIcon` · `Layers01Icon`
- **文档与书写**：`File01Icon` · `Folder01Icon` · `NoteIcon` · `PencilEdit01Icon` · `PencilEdit02Icon` · `PenTool03Icon` · `QuillWrite01Icon` · `HighlighterIcon` · `PaintBrush01Icon` · `Link01Icon` · `LinkSquare02Icon`
- **媒体与控制**：`Image01Icon` · `Video01Icon` · `MusicNote01Icon` · `PlayIcon` · `PauseIcon` · `VolumeHighIcon` · `VolumeOffIcon`
- **效率与结构**：`Clock01Icon` · `Timer01Icon` · `Calendar01Icon` · `CheckListIcon` · `KanbanIcon` · `Table01Icon` · `CodeIcon` · `SourceCodeIcon` · `Bookmark01Icon` · `StarIcon` · `Tag01Icon` · `LockIcon` · `SquareUnlock01Icon` · `EyeIcon` · `ViewOffIcon`
- **文字与对齐**：`TextIcon` · `TextFontIcon` · `TextAlignLeftIcon` · `TextAlignCenterIcon` · `TextAlignRightIcon` · `AlignTopIcon` · `AlignVerticalCenterIcon` · `AlignBottomIcon`
