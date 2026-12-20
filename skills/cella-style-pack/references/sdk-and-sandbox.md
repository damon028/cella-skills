# `@cella/style-sdk`、公开主题令牌与沙箱边界参考

权威来源：Cella `src/style-sdk/{types,primitives,palette,context}.ts`、`src/remote-tree/security.ts`、`src/main/canvas/stylePacks/cssSanitizer.ts`。

---

## 1. `CardProps` 完整注入契约

`Card`、`FocusView`、`SidebarView` 三者接收完全相同的标准 `CardProps<TVm, TCommands, TStyleProps>`：

```ts
interface CardProps<TVm, TCommands, TStyleProps> {
  readonly nodeId: string
  readonly packId: string
  readonly vm: Readonly<TVm>                       // 能力包 deriveViewModel 派生只读视图模型
  readonly commands: TCommands                     // 受控业务命令（名称对应 requiredTools）
  readonly styleProps: Readonly<TStyleProps>       // 本包 style.props[packId]（已合并默认值）
  readonly styleTint?: string                      // 共享 node.style.tint（'1'..'9' 或 '#hex'；默认时为 undefined）
  readonly updateStyleProps: (patch: Partial<TStyleProps>) => void
  readonly actorState: Readonly<{ activeActor: 'idle' | 'human' | 'agent'; lockedForEdit: boolean }>
  readonly lastCommit?: Readonly<{ origin: string; rev: number; takeoverEpoch: number }>
  readonly layout: Readonly<{ x: number; y: number; width: number; height: number; rotation?: number }> | undefined
  readonly selected: boolean
  readonly dragging: boolean
  // L2 统一正文编辑态（文字/便签类节点使用）
  readonly isEditing?: boolean
  readonly editTrigger?: Readonly<{ reason: 'place' | 'dblclick' | 'enter'; clientX?: number; clientY?: number }>
  readonly onRequestExitEdit?: (options?: { keepSelected?: boolean; restoreCanvasFocus?: boolean; isEmptyDraft?: boolean }) => void
  readonly registerEditFlush?: (flush: (() => { isEmptyDraft?: boolean } | undefined) | null) => void
  readonly onTransientLayoutPreview?: (layout: Readonly<{ x: number; y: number; width: number; height: number; rotation?: number }> | null) => void
  // 受控宿主动作与端口
  readonly openExternalUrl: (url: string) => void
  readonly ports: { dispatchIntent(targetId: string, port: string, intent: string, payload?: unknown): unknown }
  // 仅 SidebarView 接收：跨节点拖入实时落点
  readonly dropPreview?: Readonly<{ active: boolean; x: number; y: number; xRatio: number; yRatio: number; sourceNodeIds: readonly string[]; itemCount: number; insertIndex?: number }>
}
```

### 常用 Hooks 与辅助函数（从 `@cella/style-sdk` 导入）
- `useStyleTranslation()` → `{ t(key, vars?) }`：读取本包 `messages/*.json`（内置包为 `messages.ts`），找不到键时回退默认词典。
- `resolveStylePaletteColor(color, table = 'fill', fallback)`：把 `'1'..'9'` 映射为 `var(--palette-fill-n)` / `var(--palette-content-n)`，校验并透传 `#hex`，缺省返回 `fallback`。
- `normalizeStyleTint(raw)`：将空值与 `'default'` 哨兵归为 `undefined`。
- `usePortIntentHandler(portId, intent, handler)`：监听发向本节点的端口交互意图。

---

## 2. 7 大受控原语与安全 HTML/SVG 白名单

外部 `.cstyle` 仅放行以下元素（其余标签会被主线程接收器丢弃）：

### 7 大 `@cella/style-sdk` 大写原语
1. `<ScrollArea orientation="vertical | horizontal | both">`：隔离滚轮，防止卡内滚动被画布缩放/平移抢走（自动注入 `nowheel`）。
2. `<InteractiveSurface gesture="nodrag | nowheel | both" onClick onPointerDown onKeyDown>`：隔离交互热区与画布拖拽冲突。
3. `<Icon name="NoteIcon" size={16} strokeWidth={1.5} />`：仅接受白名单 Hugeicons 图标名。
4. `<Image src="..." alt="..." fit="contain | cover | fill | none | scale-down" />`：仅放行 `cella-asset://`、同源 `cella-style://<ownOrigin>/assets/...`、`https://`、`data:image/(png|jpeg|webp|gif)`；**物理拦截 `data:image/svg+xml`**。
5. `<Port id="main" side="top | right | bottom | left" kind="source | target | both" />`：声明连线锚点（宿主映射为真实 React Flow `<Handle>`）。
6. `<HostSlot name="..." />`：声明宿主接管插槽（自动建立 `@scope` 内洞边界）。
7. `<MediaVideoSurface sessionId="..." fit="contain" />`：挂载主线程 `ControllerHost` 活体视频画面。

### 安全 HTML / SVG 标签白名单
- **HTML**：`div` `span` `p` `h1`–`h6` `section` `header` `footer` `article` `aside` `main` `nav` `ul` `ol` `li` `dl` `dt` `dd` `label` `time` `code` `pre` `strong` `em` `small` `mark` `hr` `br` `button`（仅 `type="button" | "reset"`）`input`（仅 `type="text" | "number" | "range" | "checkbox" | "radio" | "search" | "color"`）`textarea` `select` `option`。
- **SVG**：`svg` `g` `path` `circle` `ellipse` `rect` `line` `polyline` `polygon` `defs` `linearGradient` `radialGradient` `stop` `clipPath` `mask` `pattern` `text` `tspan` `title` `use`。
- **明确禁用标签**：`iframe`、`webview`、`object`、`embed`、`frame`、`script`、`style`、`link`、`meta`、`base`、`form`、`a`、`img`（用 `<Image>` 替代）、`video`、`audio`、`canvas`（外部包禁用）、`foreignObject`。
- **手势隔离属性**：所有安全 HTML/SVG 元素都支持 `canvasGesture="nodrag" | "nowheel" | "both"`。
- **Worker 净化事件载荷**：外部 `.cstyle` 回调拿到的是纯 JSON 载荷（直接读 `e.value`、`e.checked`、`e.key`、`e.metaKey` 等），**没有真实 DOM `e.target`**；写兼容双轨的代码时可采用 `const val = typeof e?.value === 'string' ? e.value : e?.target?.value ?? ''`。

---

## 3. 28 枚 `--cella-*` 公开只读语义令牌

常规卡面 UI 统一绑定以下令牌（自动随明暗主题翻转，严禁组件内按 `isDark` 分支）：

| 分组 | 公开令牌 |
|---|---|
| **表面层级（6）** | `--cella-surface-canvas` · `--cella-surface-paper` · `--cella-surface-card` · `--cella-surface-sunken` · `--cella-surface-hover` · `--cella-surface-selected` |
| **文本与墨色（4）** | `--cella-text` · `--cella-text-secondary` · `--cella-text-tertiary` · `--cella-on-accent` |
| **描边与状态（8）** | `--cella-border` · `--cella-border-strong` · `--cella-accent` · `--cella-accent-tint` · `--cella-accent-text` · `--cella-info` · `--cella-success` · `--cella-danger` |
| **圆角与字体（6）** | `--cella-radius-sm`（6px）· `--cella-radius-md`（8px）· `--cella-radius-lg`（12px）· `--cella-font-sans` · `--cella-font-serif`（随包 Source Serif 4 + Noto Serif SC）· `--cella-font-mono` |
| **海拔与光影（4）** | `--cella-shadow-card` · `--cella-shadow-card-drag` · `--cella-drop-shadow-card` · `--cella-drop-shadow-card-drag` |

> **物理材质例外（如便签纸色、墨水屏机身）**：表达实体物理纸张/硬件时，可使用材质固定色或 `resolveStylePaletteColor(styleTint, 'fill')`，但仍须在深色自定义 `#hex` 时按相对亮度自适应文字墨色，绝不引入 `isDark` 判断。

---

## 4. `style.css` 净化与作用域规则

主进程安装/打包期使用 `lightningcss`（`errorRecovery: false`）执行严格重写并包裹 `@scope ([data-cstyle-scope="<packId>"]) to ([data-cstyle-slot])`：

- **必须遵守**：
  - 所有类名使用包专属前缀（如 `.my-polaroid-root`），避免与宿主类名冲突。
  - 根元素填满宿主分配框体：`width: 100%; height: 100%; box-sizing: border-box;`。
  - 引用包内资产使用相对路径 `url("./assets/texture.png")` 或本地字体 `url("./assets/font.woff2")`（打包器自动校验引用存在性并重写为同源 URL）。
- **严禁出现（会被 `lightningcss` 硬拒）**：
  - 禁用选择器：`html`、`body`、`:root`、`:host`、`:host-context`。
  - 禁用 `@` 规则：`@import`、`@namespace`、`@layer`、`@property`、`@scope`、`@page`、`@viewport`、`@-moz-document`、`@view-transition`。
  - 禁用 URL：任何 `http://` / `https://` 远程资源、`data:image/svg+xml`、`javascript:`、路径穿越 `../`。
  - 禁用 `position: fixed`（宿主外层安全边界会拦截固定定位出逃）。
