<div align="center">

# Cella Skills

**面向第三方生态开发者的 [Cella](https://github.com/damon028/Cella) 外部扩展与样式包 AI 编程技能集**

[English](./README.md) · **简体中文**

[![Agent Skills](https://img.shields.io/badge/Agent%20Skills-Open%20Standard-1A73E8?style=flat-square)](https://agentskills.io)
[![Multi-Agent](https://img.shields.io/badge/Works%20With-Claude%20Code%20%7C%20Codex%20%7C%20Antigravity%20%7C%20Cursor%20%7C%20Copilot-D97757?style=flat-square)](#-安装方式)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A518-3C873A?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-595B5F?style=flat-square)](./LICENSE)

[技能目录](#-已收录技能) · [安装方式](#-安装方式) · [快速上手](#-快速上手开发一款-cstyle-便签样式包) · [仓库结构](#-仓库结构) · [扩展与维护](#-扩展与维护)

</div>

---

## 简介

**Cella Skills** 遵循开放的 **Agent Skills** 规范与渐进披露（Progressive Disclosure）实践，专为 Cella 第三方生态开发者打造。本仓库将 Cella 公开的画布节点能力契约、样式包沙箱红线、受控 SDK 原语与零依赖静态预检脚本封装为模块化技能，让编程智能体（Antigravity、Claude Code、Codex、Cursor、GitHub Copilot 等）无需依赖 Cella 内部源码仓库，即可高一次通过率地开发并预检外部 `.cstyle` 扩展。

---

## 📦 已收录技能

| 技能 | 目录 | 适用场景 | 内置工具脚本 |
|---|---|---|---|
| **Cella 外部样式包开发**<br>`cella-style-pack` | [`skills/cella-style-pack`](./skills/cella-style-pack/SKILL.md) | 面向第三方开发者，端到端开发与预检 Cella 画布节点外部独立 `.cstyle` 样式包；首批提供 `sticky-note` 能力契约、`@cella/style-sdk` 原语、28 枚 `--cella-*` 公开令牌、68 枚图标白名单及 `FocusView` / `SidebarView` 软骨架参考 | `init-pack.js`（脚手架）<br>`validate-pack.js`（零依赖静态预检） |

> 后续将随 Cella 生态开放持续扩充更多公开节点能力契约（Markdown / 图片 / 音频 / 数据节点等）及 `.cwidget` 画布小组件开发技能。

---

## 🚀 安装方式

### 全平台通用（Cursor / Antigravity / Windsurf / Codex / Claude Code 等）

使用 [skills.sh](https://skills.sh) 通用 CLI 一键安装，支持交互选择目标智能体或指定单个技能：

```bash
# 安装本仓库全部技能
npx skills@latest add damon028/cella-skills

# 仅安装单个技能
npx skills@latest add damon028/cella-skills --skill=cella-style-pack

# 后续更新
npx skills@latest update
```

### 原生插件市场（托管自动更新）

- **Claude Code**
  ```text
  /plugin marketplace add damon028/cella-skills
  /plugin install cella-canvas-skills@cella-skills
  ```

- **Codex**
  ```bash
  codex plugin marketplace add damon028/cella-skills
  codex plugin add cella-canvas-skills@cella-skills
  ```

- **GitHub Copilot（CLI & VS Code）**
  ```bash
  copilot plugin marketplace add damon028/cella-skills
  copilot plugin install cella-canvas-skills@cella-skills
  ```

### 手动克隆挂载

```bash
git clone https://github.com/damon028/cella-skills.git

# 挂载到指定项目（推荐）
mkdir -p <your-project>/.agents/skills
cp -R cella-skills/skills/cella-style-pack <your-project>/.agents/skills/

# 或挂载到本机全局技能目录
mkdir -p ~/.agents/skills
cp -R cella-skills/skills/cella-style-pack ~/.agents/skills/
```

---

## 🛠 快速上手：开发一款 `.cstyle` 便签样式包

安装技能后，直接向你的编程智能体描述想要制作的卡面视觉风格，智能体将自动按 [`SKILL.md`](./skills/cella-style-pack/SKILL.md) 中的 5 步流程执行；你也可以手动运行内置的零依赖工具脚本：

```bash
# 1. 初始化合规样式包目录骨架（零依赖）
node skills/cella-style-pack/scripts/init-pack.js ./my-polaroid-note \
  --pack-id acme/polaroid-note \
  --target-type sticky-note \
  --name-zh "拍立得便签" \
  --name-en "Polaroid Note" \
  --resize-mode aspect-locked

# 2. 零依赖静态预检（校验 manifest、图标白名单、沙箱禁令、CSS 与配额）
node skills/cella-style-pack/scripts/validate-pack.js ./my-polaroid-note
```

> **提示**：`init-pack.js` 与 `validate-pack.js` 为 100% 纯 Node.js 标准库实现，零外部依赖，可在任意目录独立运行并交付合规的样式包源码目录。

---

## 🗂 仓库结构

```text
cella-skills/
├── .claude-plugin/
│   └── marketplace.json                # Claude Code & Copilot 插件市场清单
├── .agents/
│   └── plugins/
│       └── marketplace.json            # Codex 插件市场清单
├── .codex-plugin/
│   └── plugin.json                     # Codex 插件元数据
├── skills/
│   └── cella-style-pack/
│       ├── SKILL.md                    # 技能主入口（触发条件 + 5 步工作流 + 完成判据）
│       ├── references/                 # 渐进披露参考文档（按需读取）
│       │   ├── manifest-and-controls.md
│       │   ├── sdk-and-sandbox.md
│       │   ├── extended-views.md
│       │   └── capabilities/
│       │       ├── sticky-note.md
│       │       └── _template.md
│       ├── assets/starter-cstyle/      # 最小可运行外部 .cstyle 样板
│       └── scripts/                    # init-pack.js / validate-pack.js（零依赖 ESM）
├── template/
│   └── SKILL.md                        # 新增技能模板
├── LICENSE
├── README.md                           # 英文主文档
└── README.zh-CN.md                     # 简体中文文档
```

---

## 🔄 扩展与维护

- **为 `cella-style-pack` 增加新节点支持**：复制 `skills/cella-style-pack/references/capabilities/_template.md` 为 `<type>.md`，填齐目标能力包的 `ViewModel` 与 `tools` 契约即可，无需改写主 `SKILL.md`。
- **新增独立技能**：复制 `template/SKILL.md` 到 `skills/<new-skill-name>/SKILL.md`，并在 `.claude-plugin/marketplace.json` 的对应 `plugins[].skills` 数组中注册路径。

---

## 📄 License

本项目基于 [MIT License](./LICENSE) 开源。
