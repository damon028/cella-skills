<div align="center">

# Cella Skills

**Agent skills for third-party developers building and validating [Cella](https://github.com/damon028/Cella) canvas style packs and extensions**

**English** · [简体中文](./README.zh-CN.md)

[![Agent Skills](https://img.shields.io/badge/Agent%20Skills-Open%20Standard-1A73E8?style=flat-square)](https://agentskills.io)
[![Multi-Agent](https://img.shields.io/badge/Works%20With-Claude%20Code%20%7C%20Codex%20%7C%20Antigravity%20%7C%20Cursor%20%7C%20Copilot-D97757?style=flat-square)](#-installation)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A518-3C873A?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-595B5F?style=flat-square)](./LICENSE)

[Available Skills](#-available-skills) · [Installation](#-installation) · [Quick Start](#-quick-start-build-a-cstyle-sticky-note-pack) · [Repository Structure](#-repository-structure) · [Extending](#-extending--maintaining)

</div>

---

## Overview

**Cella Skills** follows the open **Agent Skills** specification and progressive-disclosure best practices. Built specifically for third-party Cella ecosystem developers, it packages Cella's public canvas node contracts, style-pack sandbox guardrails, controlled SDK primitives, and zero-dependency validation scripts into modular skills—enabling AI coding agents (Antigravity, Claude Code, Codex, Cursor, GitHub Copilot, and more) to author and preflight-validate `.cstyle` extensions reliably without needing access to Cella's internal source repository.

---

## 📦 Available Skills

| Skill | Path | What It Covers | Included Scripts |
|---|---|---|---|
| **Cella Style Pack**<br>`cella-style-pack` | [`skills/cella-style-pack`](./skills/cella-style-pack/SKILL.md) | End-to-end guide for third-party developers to build and preflight-validate external `.cstyle` card faces for Cella canvas nodes. Ships with the `sticky-note` capability contract, `@cella/style-sdk` primitives, 28 `--cella-*` public tokens, 68 allowlisted Hugeicons, and `FocusView` / `SidebarView` layout references. | `init-pack.js` (scaffolding)<br>`validate-pack.js` (zero-dep static preflight) |

> More public node capability contracts (Markdown, Image, Audio, Data nodes, etc.) and `.cwidget` canvas widget authoring skills will be added as Cella's extension ecosystem expands.

---

## 🚀 Installation

### Universal CLI (Cursor / Antigravity / Windsurf / Codex / Claude Code & more)

Install across any Agent Skills–compatible tool via [skills.sh](https://skills.sh):

```bash
# Install all skills from this repository
npx skills@latest add damon028/cella-skills

# Or install a single skill
npx skills@latest add damon028/cella-skills --skill=cella-style-pack

# Update later
npx skills@latest update
```

### Native Plugin Marketplaces (Auto-Updating)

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

- **GitHub Copilot (CLI & VS Code)**
  ```bash
  copilot plugin marketplace add damon028/cella-skills
  copilot plugin install cella-canvas-skills@cella-skills
  ```

### Manual Clone

```bash
git clone https://github.com/damon028/cella-skills.git

# Project-level (recommended)
mkdir -p <your-project>/.agents/skills
cp -R cella-skills/skills/cella-style-pack <your-project>/.agents/skills/

# Or machine-wide
mkdir -p ~/.agents/skills
cp -R cella-skills/skills/cella-style-pack ~/.agents/skills/
```

---

## 🛠 Quick Start: Build a `.cstyle` Sticky Note Pack

Once installed, simply describe the card face style you want to your coding agent—it will follow the 5-step workflow in [`SKILL.md`](./skills/cella-style-pack/SKILL.md). You can also run the bundled zero-dependency scripts directly:

```bash
# 1. Scaffold a compliant style pack directory (zero dependencies)
node skills/cella-style-pack/scripts/init-pack.js ./my-polaroid-note \
  --pack-id acme/polaroid-note \
  --target-type sticky-note \
  --name-zh "拍立得便签" \
  --name-en "Polaroid Note" \
  --resize-mode aspect-locked

# 2. Run zero-dependency static preflight (manifest, icons, sandbox rules, CSS, quotas)
node skills/cella-style-pack/scripts/validate-pack.js ./my-polaroid-note
```

> **Note**: Both `init-pack.js` and `validate-pack.js` use only Node.js built-in modules and run completely standalone with zero external dependencies.

---

## 🗂 Repository Structure

```text
cella-skills/
├── .claude-plugin/
│   └── marketplace.json                # Claude Code & Copilot marketplace catalog
├── .agents/
│   └── plugins/
│       └── marketplace.json            # Codex plugin marketplace catalog
├── .codex-plugin/
│   └── plugin.json                     # Codex plugin manifest
├── skills/
│   └── cella-style-pack/
│       ├── SKILL.md                    # Entrypoint (triggers, 5-step workflow, completion criteria)
│       ├── references/                 # Progressively disclosed references
│       │   ├── manifest-and-controls.md
│       │   ├── sdk-and-sandbox.md
│       │   ├── extended-views.md
│       │   └── capabilities/
│       │       ├── sticky-note.md
│       │       └── _template.md
│       ├── assets/starter-cstyle/      # Minimal runnable external .cstyle template
│       └── scripts/                    # init-pack.js / validate-pack.js (zero-dep ESM)
├── template/
│   └── SKILL.md                        # Starter template for new skills
├── LICENSE
├── README.md                           # English documentation (default)
└── README.zh-CN.md                     # Simplified Chinese documentation
```

---

## 🔄 Extending & Maintaining

- **Add a new node contract to `cella-style-pack`**: Copy `skills/cella-style-pack/references/capabilities/_template.md` to `<type>.md` and document the capability's `ViewModel` and `tools`—no changes to `SKILL.md` required.
- **Add a new skill**: Copy `template/SKILL.md` to `skills/<new-skill-name>/SKILL.md` and register its path in `.claude-plugin/marketplace.json`.

---

## 📄 License

Licensed under the [MIT License](./LICENSE).
