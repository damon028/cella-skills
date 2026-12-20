# 目标节点能力契约模板：`<中文名>`（`<type>`）

> 每当 Cella 仓库新增一个开放外部 `.cstyle` 换皮（`allowExternalStylePacks: true`）的能力包时，复制本文件为 `references/capabilities/<type>.md`，填齐以下 5 节后即可供智能体按需读取，无需改动 `SKILL.md`。

对应能力包：`@cella/cap-<type>`（`src/capabilities/<type>/`）  
开放外部 `.cstyle`：`true`  
支持扩展视图：`focus: true | false` · `sidebar: true | false`

---

## 1. 契约版本与必备工具

- `targetType`：`"<type>"`
- `capabilityVersionRange`：`^1.0.0`
- `requiredTools`：`[...]`

---

## 2. 只读视图模型 `<Type>ViewModel`（`props.vm`）

```ts
export interface <Type>ViewModel {
  // 列出 deriveViewModel 输出的全部只读字段与含义
}
```

---

## 3. 可调用工具 `props.commands`

| 工具名 | 入参 Schema | 语义与注意事项 |
|---|---|---|
| `<toolName>` | `{ ... }` | 描述调用效果与是否进撤销栈 |

---

## 4. `style.tint`、端口与 `styleControls` 约定

- 是否消费共享 `styleTint` 及默认回落档位。
- 是否声明必需 `<Port>`（列出 `requiredPorts` ID）。
- 推荐的 `styleControls` 与可选 `primaryActions`（最多 2 项）。

---

## 5. 几何、海拔与特殊交互约定

- 推荐 `defaultSize`、`minSize`、`resizeMode`、`elevation`。
- 是否使用 L2 `isEditing`、`<HostSlot>`、`<MediaVideoSurface>` 或 `SidebarView` 的 `dropPreview`。
