<div align="center">

# Cella Skills

**Agent skills for building, validating, and bundling [Cella](https://github.com/damon028/Cella) canvas extensions and style packs**

**English** · [简体中文](./README.zh-CN.md)

[![Agent Skills](https://img.shields.io/badge/Agent%20Skills-Open%20Standard-1A73E8?style=flat-square)](https://agentskills.io)
[![Multi-Agent](https://img.shields.io/badge/Works%20With-Claude%20Code%20%7C%20Codex%20%7C%20Antigravity%20%7C%20Cursor%20%7C%20Copilot-D97757?style=flat-square)](#-installation)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522.15-3C873A?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-595B5F?style=flat-square)](./LICENSE)

[Available Skills](#-available-skills) · [Installation](#-installation) · [Quick Start](#-quick-start-build-a-cstyle-sticky-note-pack) · [Repository Structure](#-repository-structure) · [Extending](#-extending--maintaining)

</div>

---

## Overview

**Cella Skills** follows the open **Agent Skills** specification and progressive-disclosure best practices. It packages Cella's canvas node contracts, style-pack sandbox guardrails, controlled SDK primitives, and deterministic validation scripts into modular skills—enabling AI coding agents (Antigravity, Claude Code, Codex, Cursor, GitHub Copilot, and more) to author, validate, and bundle Cella extensions reliably without reading the entire main repository.

---

## 📦 Available Skills

| Skill | Path | What It Covers | Included Scripts |
|---|---|---|---|
| **Cella Style Pack**<br>`cella-style-pack` | [`skills/cella-style-pack`](./skills/cella-style-pack/SKILL.md) | End-to-end guide for developing, validating, and bundling external `.cstyle` card faces for Cella canvas nodes (plus the built-in official face integration branch). Ships with the `sticky-note` capability contract, `@cella/style-sdk` primitives, 28 `--cella-*` public tokens, 68 allowlisted Hugeicons, and `FocusView` / `SidebarView` layout references. | `init-pack.mjs` (scaffolding)<br>`validate-pack.mjs` (zero-dep static preflight)<br>`pack.mjs` (bundler bridge) |

> More node capability contracts (Markdown, Image, Audio, Data nodes, etc.) and `.cwidget` canvas widget authoring skills will be added alongside Cella's Clean-Slate vNext milestones.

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

Once installed, simply describe the card face style you want to your coding agent—it will follow the 6-step workflow in [`SKILL.md`](./skills/cella-style-pack/SKILL.md). You can also run the bundled zero-dependency scripts directly:

```bash
# 1. Scaffold a compliant style pack directory (zero dependencies)
node skills/cella-style-pack/scripts/init-pack.mjs ./my-polaroid-note \
  --pack-id acme/polaroid-note \
  --target-type sticky-note \
  --name-zh "拍立得便签" \
  --name-en "Polaroid Note" \
  --resize-mode aspect-locked

# 2. Run zero-dependency static preflight (manifest, icons, sandbox rules, CSS, quotas)
node skills/cella-style-pack/scripts/validate-pack.mjs ./my-polaroid-note

# 3. Bundle into a verified .cstyle archive via local Cella repo (requires Node.js >= 22.15)
CELLA_REPO=/path/to/Cella \
  node skills/cella-style-pack/scripts/pack.mjs ./my-polaroid-note -o ./acme--polaroid-note.cstyle
```

> **Note**: Both `init-pack.mjs` and `validate-pack.mjs` use only Node.js built-in modules and run standalone anywhere. Producing the final `.cstyle` archive currently delegates to the Cella repository's bundler via `CELLA_REPO` or `--cella-root`.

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
│       ├── SKILL.md                    # Entrypoint (triggers, 6-step workflow, completion criteria)
│       ├── references/                 # Progressively disclosed references
│       │   ├── manifest-and-controls.md
│       │   ├── sdk-and-sandbox.md
│       │   ├── extended-views.md
│       │   ├── builtin-integration.md
│       │   └── capabilities/
│       │       ├── sticky-note.md
│       │       └── _template.md
│       ├── assets/starter-cstyle/      # Minimal runnable external .cstyle template
│       └── scripts/                    # init-pack / validate-pack / pack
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
