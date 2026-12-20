# 扩展视图开发参考：`FocusView`（聚焦视图）与 `SidebarView`（侧栏视图）

仅当 `manifest.json` 声明 `"views": { "focus": true }` 或 `"sidebar": true` 时读取本文件。

---

## 1. 两级回落规则（切忌重复造轮子）

宿主通过 `activePack.views?.[kind] ?? defaultPack.views?.[kind] ?? null` 解析扩展视图：

- 如果你开发的样式包**只想美化画布小卡面**，**不要**在 `manifest.json` 中写 `views`，也无需编写 `FocusView` / `SidebarView`——打开聚焦或侧栏时，宿主会自动回落挂载该节点官方 `default` 包的标准视图。
- 只有当你确实要提供**全新风格的聚焦或侧栏界面**（或在开发新节点的 `default/` 官方默认包）时，才声明 `views` 并导出对应组件。
- 单个扩展视图抛错或超时只收起该视图并回退卡面，绝不会杀死画布卡面会话。

---

## 2. 导出方式与 `manifest.json` 声明

1. **`manifest.json`**：
   ```json
   "views": {
     "focus": true,
     "sidebar": true
   }
   ```
2. **外部 `.cstyle`（`entry.tsx`）**：具名导出 `export function FocusView(props: CardProps<...>)` 和/或 `export function SidebarView(props: CardProps<...>)`。
3. **内置官方样式包**：拆分为独立文件 `FocusView.tsx`、`SidebarView.tsx`（及对应 `.test.tsx`），并在 `index.ts` 导出对象上挂载 `FocusView`、`SidebarView`。

---

## 3. 聚焦视图软骨架 `<FocusLayout>`（`F1 ~ F4`）

宿主容器以 `inset: 0` 铺满当前画布面，右上角固定 `48×48px` 安全区承载唯一 `[✕]` 关闭圆钮（注入 `--cella-focus-bar-h: 48px`、`--cella-focus-safe-right: 48px`）。样式包严禁自绘关闭按钮或遮挡右上角 `48×48px` 热区。

使用 `@cella/style-sdk` 导出的 `<FocusLayout>`（未选用的区域自动占 `0px`）：

```tsx
import { FocusLayout } from '@cella/style-sdk'

export function FocusView(props: CardProps<MyVm, MyCommands, MyStyleProps>) {
  return (
    <FocusLayout
      toolbar={
        <FocusLayout.Toolbar
          left={<span>标题或目录钮</span>}          // 1A 左槽
          center={<div>视图分段或格式簇</div>}       // 1B 中槽
          right={<div>搜索或更多</div>}             // 1C 右槽（已自动避让右侧 48px [✕]）
        />
      }
      leftPanel={
        <FocusLayout.SidePanel side="left" width={240}>  {/* 宽度自动夹紧 [200, 280] */}
          {/* F2L 左侧导航/大纲 */}
        </FocusLayout.SidePanel>
      }
      stage={
        <FocusLayout.Stage variant="reading" maxWidth={720}>
          {/* F3 主舞台：variant = 'reading' (680~720px) | 'fluid' (100% 滚动) | 'stage' (居中媒体舞台) */}
        </FocusLayout.Stage>
      }
      statusBar={
        <FocusLayout.StatusBar left={<span>字数统计</span>} right={<span>只读状态</span>} />
      }
    />
  )
}
```

- `F2R` 右侧辅栏通过 `rightPanel={<FocusLayout.SidePanel side="right" width={260} />}`（夹紧 `[240, 280]`）声明。
- `F4` 状态栏（`30~32px`）自动限定在中央 `F3` 列内，不横跨左右侧栏。

---

## 4. 侧栏视图软骨架 `<SidebarLayout>`（`S1 ~ S3`）

宿主容器提供顶部居中 `34×4px` 磁贴把手（支持四段式贴边 ↔ 悬浮拖拽与双击归边/换边）及右上角 `44×44px` 安全区唯一 `[✕]` 关闭钮（注入 `--cella-sidebar-bar-h: 44px`、`--cella-sidebar-safe-right: 44px`）。

使用 `@cella/style-sdk` 导出的 `<SidebarLayout>`：

```tsx
import { SidebarLayout } from '@cella/style-sdk'

export function SidebarView(props: CardProps<MyVm, MyCommands, MyStyleProps>) {
  return (
    <SidebarLayout
      header={
        <SidebarLayout.Header
          leading={<span>紧凑副标题或筛选胶囊</span>}
          actions={<button type="button">最多 2 枚动作</button>}  // 硬封顶 SIDEBAR_HEADER_MAX_ACTIONS = 2
        />
      }
      footer={
        <SidebarLayout.Footer>
          {/* S3 底部固定输入栏或状态行（40~44px） */}
        </SidebarLayout.Footer>
      }
    >
      <SidebarLayout.Body>
        {/* S2 单列垂直滚动区；若省略 header，会自动加 44px 顶部避让防撞把手与 [✕] */}
        {/* 可消费 props.dropPreview 渲染跨节点拖入插入线（子项可标 data-drop-index） */}
      </SidebarLayout.Body>
    </SidebarLayout>
  )
}
```

### 侧栏结构约束
- 严禁在侧栏内再切二级左右分栏（始终保持单列纵向阅读/编辑流）。
- `SidebarHeader` 结构上不支持三栏居中槽，右侧 `actions` 自动截断至最多 2 个。
- 如需支持跨画布节点拖入摘录，可读取 `props.dropPreview`（含 `active`、`x/y`、`xRatio/yRatio`、`itemCount`、`insertIndex`）绘制纯视觉插入指示线；落点确认由宿主通过能力包端口投递。
