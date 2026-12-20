#!/usr/bin/env node
/**
 * Cella 样式包零依赖静态预检脚本（纯 Node.js ESM）。
 * 覆盖：目录与体积配额、manifest.json 契约与 68 枚图标白名单、源码沙箱导入与安全标签、
 * CSS 禁用选择器/@规则/外链、SVG 净化检查与多语种词典完整性。
 *
 * 注意：本脚本为开发期零依赖快速预检；外部 `.cstyle` 最终打包仍须通过
 * Cella 权威打包器（`scripts/pack.mjs` -> `scripts/pack-cstyle.mjs`）完成完整编译与净化。
 */

import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const LIMITS = {
  MAX_UNCOMPRESSED_BYTES: 15 * 1024 * 1024,
  MAX_FILE_COUNT: 100,
  MAX_ENTRY_BYTES: 512 * 1024,
  MAX_STYLE_BYTES: 256 * 1024,
  MAX_MANIFEST_BYTES: 64 * 1024,
  MAX_ASSET_BYTES: 2 * 1024 * 1024
}

const PACK_ID_RE = /^[a-z0-9][a-z0-9-]{0,31}\/[a-z0-9][a-z0-9-]{0,47}$/
const TARGET_TYPE_RE = /^[a-z][a-z0-9-]{0,63}$/
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/
const RESERVED_SCOPES = new Set(['official', 'cella'])
const ENTRY_CANDIDATES = ['entry.tsx', 'entry.ts', 'entry.jsx', 'entry.js', 'entry.mjs']
const ALLOWED_PREVIEW_FILES = new Set(['preview.svg', 'preview.png', 'preview.webp'])
const ALLOWED_ASSET_EXTS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.svg',
  '.woff2',
  '.woff',
  '.ttf',
  '.otf'
])

const ALLOWED_TOP_MANIFEST_KEYS = new Set([
  'manifestVersion',
  'packId',
  'targetType',
  'version',
  'capabilityVersionRange',
  'requiredTools',
  'minAppVersion',
  'minSdkVersion',
  'name',
  'description',
  'author',
  'license',
  'preview',
  'nodeIdentity',
  'headerMode',
  'elevation',
  'elevationRadius',
  'geometry',
  'views',
  'primaryActions',
  'styleControls',
  'uiStateSchema'
])

const VALID_RESIZE_MODES = new Set([
  'free',
  'aspect-locked',
  'width-only',
  'proportional-and-width',
  'none'
])
const VALID_HEADER_MODES = new Set(['follow-setting', 'active-only', 'none'])
const VALID_ELEVATIONS = new Set(['none', 'card', 'custom'])
const VALID_ELEVATION_RADII = new Set(['sm', 'md', 'lg'])
const VALID_CONTROL_TYPES = new Set([
  'select',
  'segmented',
  'toggle',
  'slider',
  'palette',
  'number',
  'status-action'
])

/** Mirrors `src/style-sdk/iconNames.ts::STYLE_SDK_ICON_NAMES` (68 icons). */
const ALLOWED_ICONS = new Set([
  'Add01Icon',
  'Remove01Icon',
  'Cancel01Icon',
  'Tick01Icon',
  'Tick02Icon',
  'Edit02Icon',
  'Delete02Icon',
  'Copy01Icon',
  'Download01Icon',
  'Upload01Icon',
  'AiSearch01Icon',
  'Settings01Icon',
  'MoreHorizontalIcon',
  'MoreVerticalIcon',
  'ArrowLeft01Icon',
  'ArrowRight01Icon',
  'ArrowUp01Icon',
  'ArrowDown01Icon',
  'Link01Icon',
  'LinkSquare02Icon',
  'File01Icon',
  'Folder01Icon',
  'NoteIcon',
  'PencilEdit01Icon',
  'PencilEdit02Icon',
  'PenTool03Icon',
  'QuillWrite01Icon',
  'HighlighterIcon',
  'PaintBrush01Icon',
  'Image01Icon',
  'Video01Icon',
  'MusicNote01Icon',
  'PlayIcon',
  'PauseIcon',
  'VolumeHighIcon',
  'VolumeOffIcon',
  'Clock01Icon',
  'Timer01Icon',
  'Calendar01Icon',
  'CheckListIcon',
  'KanbanIcon',
  'Table01Icon',
  'CodeIcon',
  'SourceCodeIcon',
  'TextIcon',
  'TextFontIcon',
  'TextAlignLeftIcon',
  'TextAlignCenterIcon',
  'TextAlignRightIcon',
  'AlignTopIcon',
  'AlignVerticalCenterIcon',
  'AlignBottomIcon',
  'Bookmark01Icon',
  'StarIcon',
  'Tag01Icon',
  'LockIcon',
  'SquareUnlock01Icon',
  'EyeIcon',
  'ViewOffIcon',
  'SparklesIcon',
  'InformationCircleIcon',
  'Alert02Icon',
  'CheckmarkCircle02Icon',
  'RefreshIcon',
  'FilterIcon',
  'GridViewIcon',
  'Layers01Icon',
  'Maximize01Icon'
])

const ALLOWED_EXTERNAL_IMPORTS = new Set([
  'react',
  'react/jsx-runtime',
  'react/jsx-dev-runtime',
  '@cella/style-sdk'
])

const USAGE = `Usage: node scripts/validate-pack.mjs <packDir> [options]

Options:
  --builtin     按 Cella 仓内官方内置样式包口径校验（允许 official/*、检查 index.ts 与 Card.tsx）
  --json        以 JSON 格式输出校验结果
  -h, --help    显示帮助
`

function parseArgs(argv) {
  let packDir = ''
  let builtin = false
  let json = false
  let help = false

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '-h' || arg === '--help') help = true
    else if (arg === '--builtin') builtin = true
    else if (arg === '--json') json = true
    else if (arg.startsWith('-')) throw new Error(`未知参数: ${arg}`)
    else if (!packDir) packDir = arg
    else throw new Error(`多余的位置参数: ${arg}`)
  }

  return { packDir, builtin, json, help }
}

function lineOfIndex(text, index) {
  let line = 1
  for (let i = 0; i < index; i++) {
    if (text.charCodeAt(i) === 10) line += 1
  }
  return line
}

function stripCommentsAndStringsForCodeScan(code) {
  // 保留换行符以保持行号一致；移除块注释与行注释，避免注释里误报禁用全局名
  return code
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, (m) => ' '.repeat(m.length))
}

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
}

function walkFiles(rootDir, errors) {
  const files = []
  let totalBytes = 0

  function visit(dir) {
    for (const name of readdirSync(dir)) {
      if (name === '.DS_Store' || name === 'Thumbs.db') continue
      const full = join(dir, name)
      const rel = relative(rootDir, full).replaceAll('\\', '/')
      const lst = lstatSync(full)
      if (lst.isSymbolicLink()) {
        errors.push({ code: 'SYMLINK_FORBIDDEN', file: rel, message: '严禁包含符号链接' })
        continue
      }
      if (lst.isDirectory()) {
        if (name === 'node_modules' || name === '.git') {
          errors.push({
            code: 'FORBIDDEN_DIR',
            file: rel,
            message: `样式包目录内不应包含 ${name}/`
          })
          continue
        }
        visit(full)
      } else if (lst.isFile()) {
        const size = statSync(full).size
        totalBytes += size
        files.push({ rel, full, size })
      }
    }
  }

  visit(rootDir)
  return { files, totalBytes }
}

export function validatePackDir(packDir, { builtin = false } = {}) {
  const errors = []
  const warnings = []
  const absDir = resolve(packDir)

  const addError = (code, message, file, line) =>
    errors.push({ code, message, ...(file ? { file } : {}), ...(line ? { line } : {}) })
  const addWarn = (code, message, file, line) =>
    warnings.push({ code, message, ...(file ? { file } : {}), ...(line ? { line } : {}) })

  if (!existsSync(absDir) || !statSync(absDir).isDirectory()) {
    addError('DIR_NOT_FOUND', `目录不存在或不是文件夹: ${absDir}`)
    return { ok: false, errors, warnings }
  }

  // 1. 遍历文件与配额校验
  const { files, totalBytes } = walkFiles(absDir, errors)
  const fileMap = new Map(files.map((f) => [f.rel, f]))

  if (!builtin) {
    if (files.length > LIMITS.MAX_FILE_COUNT) {
      addError(
        'FILE_COUNT_EXCEEDED',
        `文件总数 ${files.length} 超过上限 ${LIMITS.MAX_FILE_COUNT}`
      )
    }
    if (totalBytes > LIMITS.MAX_UNCOMPRESSED_BYTES) {
      addError(
        'UNCOMPRESSED_SIZE_EXCEEDED',
        `总解压体积 ${totalBytes}B 超过上限 ${LIMITS.MAX_UNCOMPRESSED_BYTES}B (15MB)`
      )
    }
  }

  // 检查 assets/ 扩展名与体积
  for (const f of files) {
    if (f.rel.startsWith('assets/')) {
      const ext = extname(f.rel).toLowerCase()
      if (!ALLOWED_ASSET_EXTS.has(ext)) {
        addError('DISALLOWED_ASSET_EXT', `不支持的资产后缀 "${ext}"`, f.rel)
      }
      if (f.size > LIMITS.MAX_ASSET_BYTES) {
        addError('ASSET_TOO_LARGE', `单资产体积 ${f.size}B 超过 2MB 上限`, f.rel)
      }
    }
  }

  // 2. 校验 manifest.json
  const manifestFile = fileMap.get('manifest.json')
  let manifest = null
  if (!manifestFile) {
    addError('MISSING_MANIFEST', '缺少必需的 manifest.json')
  } else {
    if (manifestFile.size > LIMITS.MAX_MANIFEST_BYTES) {
      addError('MANIFEST_TOO_LARGE', `manifest.json 体积 ${manifestFile.size}B 超过 64KB 上限`, 'manifest.json')
    }
    try {
      manifest = JSON.parse(readFileSync(manifestFile.full, 'utf8'))
    } catch (err) {
      addError('INVALID_MANIFEST_JSON', `manifest.json 解析失败: ${err.message}`, 'manifest.json')
    }
  }

  const requiredLabelKeys = new Set()
  const referencedTools = new Set()

  if (manifest && typeof manifest === 'object' && !Array.isArray(manifest)) {
    // 未知顶层键 & 禁令键
    for (const key of Object.keys(manifest)) {
      if (key === 'permissions' || key === 'dataTemplate') {
        addError('FORBIDDEN_MANIFEST_KEY', `.cstyle 零权限样式包严禁声明 "${key}"`, 'manifest.json')
      } else if (!ALLOWED_TOP_MANIFEST_KEYS.has(key)) {
        addError('UNKNOWN_MANIFEST_KEY', `manifest.json 包含未定义顶层键 "${key}"`, 'manifest.json')
      }
    }

    if (manifest.manifestVersion !== 1) {
      addError('INVALID_MANIFEST_VERSION', 'manifestVersion 必须为整型 1', 'manifest.json')
    }

    if (typeof manifest.packId !== 'string' || !PACK_ID_RE.test(manifest.packId)) {
      addError(
        'INVALID_PACK_ID',
        `packId "${String(manifest.packId)}" 必须匹配 <scope>/<slug>（小写字母、数字、连字符）`,
        'manifest.json'
      )
    } else {
      const [scope] = manifest.packId.split('/')
      if (!builtin && RESERVED_SCOPES.has(scope)) {
        addError(
          'RESERVED_PACK_SCOPE',
          `外部 .cstyle 禁止使用保留命名空间 "${scope}/*"`,
          'manifest.json'
        )
      }
      if (builtin && !RESERVED_SCOPES.has(scope)) {
        addWarn(
          'BUILTIN_NON_OFFICIAL_SCOPE',
          `仓内内置样式包通常使用 official/* 命名空间（当前为 "${manifest.packId}"）`,
          'manifest.json'
        )
      }
    }

    if (typeof manifest.targetType !== 'string' || !TARGET_TYPE_RE.test(manifest.targetType)) {
      addError('INVALID_TARGET_TYPE', `targetType "${String(manifest.targetType)}" 必须为 kebab-case`, 'manifest.json')
    }

    for (const verKey of ['version', 'minAppVersion', 'minSdkVersion']) {
      if (typeof manifest[verKey] !== 'string' || !SEMVER_RE.test(manifest[verKey])) {
        addError('INVALID_SEMVER', `${verKey} 必须为合法 SemVer（如 "1.0.0"）`, 'manifest.json')
      }
    }
    if (typeof manifest.capabilityVersionRange !== 'string' || !manifest.capabilityVersionRange.trim()) {
      addError('MISSING_CAP_RANGE', 'capabilityVersionRange 必须为非空 SemVer Range（如 "^1.0.0"）', 'manifest.json')
    }

    if (!manifest.name || (typeof manifest.name !== 'string' && typeof manifest.name !== 'object')) {
      addError('MISSING_NAME', '缺少 name 声明', 'manifest.json')
    } else if (typeof manifest.name === 'object') {
      if (!manifest.name['zh-Hans'] || !manifest.name.en) {
        addWarn('INCOMPLETE_NAME_LOCALES', '建议 name 同时提供 "zh-Hans" 与 "en" 语种', 'manifest.json')
      }
    }

    if (!builtin && manifest.nodeIdentity !== undefined) {
      addWarn(
        'EXTERNAL_NODE_IDENTITY',
        '外部 .cstyle 不应声明 nodeIdentity（仅官方内置 default/ 包用于节点身份聚合）',
        'manifest.json'
      )
    }
    if (manifest.nodeIdentity) {
      const icon = manifest.nodeIdentity.icon
      if (typeof icon !== 'string' || !ALLOWED_ICONS.has(icon)) {
        addError('INVALID_ICON', `nodeIdentity.icon "${String(icon)}" 不在 68 枚 Hugeicons 白名单内`, 'manifest.json')
      }
    }

    if (manifest.headerMode !== undefined && !VALID_HEADER_MODES.has(manifest.headerMode)) {
      addError('INVALID_HEADER_MODE', `headerMode "${manifest.headerMode}" 无效`, 'manifest.json')
    }
    if (manifest.elevation !== undefined && !VALID_ELEVATIONS.has(manifest.elevation)) {
      addError('INVALID_ELEVATION', `elevation "${manifest.elevation}" 仅支持 none | card | custom`, 'manifest.json')
    }
    if (manifest.elevationRadius !== undefined && !VALID_ELEVATION_RADII.has(manifest.elevationRadius)) {
      addError('INVALID_ELEVATION_RADIUS', `elevationRadius "${manifest.elevationRadius}" 仅支持 sm | md | lg`, 'manifest.json')
    }

    // geometry
    const geo = manifest.geometry
    if (!geo || typeof geo !== 'object') {
      addError('MISSING_GEOMETRY', '缺少必需的 geometry 对象', 'manifest.json')
    } else {
      if (!geo.defaultSize || !(geo.defaultSize.width > 0) || !(geo.defaultSize.height > 0)) {
        addError('INVALID_DEFAULT_SIZE', 'geometry.defaultSize.width/height 必须大于 0', 'manifest.json')
      }
      if (!VALID_RESIZE_MODES.has(geo.resizeMode)) {
        addError('INVALID_RESIZE_MODE', `geometry.resizeMode "${String(geo.resizeMode)}" 无效`, 'manifest.json')
      }
      if (geo.resizeMode === 'aspect-locked' && geo.aspectRatio !== undefined && !(geo.aspectRatio > 0)) {
        addError('INVALID_ASPECT_RATIO', 'geometry.aspectRatio 必须大于 0', 'manifest.json')
      }
    }

    // preview
    if (manifest.preview) {
      const pFile = manifest.preview.file
      if (!ALLOWED_PREVIEW_FILES.has(pFile)) {
        addError('INVALID_PREVIEW_FILE', `preview.file 必须为 preview.svg / preview.png / preview.webp`, 'manifest.json')
      } else if (!fileMap.has(pFile)) {
        addError('MISSING_PREVIEW_FILE', `manifest 声明的预览图 "${pFile}" 在目录中不存在`, 'manifest.json')
      }
    } else {
      addWarn('NO_PREVIEW', '建议提供 preview.svg 并在 manifest.json 声明 preview 字段，以便卡面画廊展示缩略图', 'manifest.json')
    }

    const declaredTools = new Set(Array.isArray(manifest.requiredTools) ? manifest.requiredTools : [])

    // styleControls
    if (Array.isArray(manifest.styleControls)) {
      const seenKeys = new Set()
      for (const ctrl of manifest.styleControls) {
        if (!ctrl || typeof ctrl !== 'object') continue
        if (seenKeys.has(ctrl.key)) {
          addError('DUPLICATE_CONTROL_KEY', `styleControls 重复声明 key "${ctrl.key}"`, 'manifest.json')
        }
        seenKeys.add(ctrl.key)
        if (!VALID_CONTROL_TYPES.has(ctrl.type)) {
          addError('INVALID_CONTROL_TYPE', `控件 "${ctrl.key}" 的 type "${ctrl.type}" 无效`, 'manifest.json')
        }
        if (typeof ctrl.labelKey === 'string') requiredLabelKeys.add(ctrl.labelKey)

        if (ctrl.binding?.target === 'tint' && ctrl.type !== 'palette') {
          addError('INVALID_TINT_BINDING', `只有 type="palette" 允许 binding.target="tint"（"${ctrl.key}"）`, 'manifest.json')
        }
        if (ctrl.binding?.target === 'data' && typeof ctrl.binding.tool === 'string') {
          referencedTools.add(ctrl.binding.tool)
        }
        if (ctrl.type === 'status-action' && typeof ctrl.actionTool === 'string') {
          referencedTools.add(ctrl.actionTool)
        }
        if (Array.isArray(ctrl.options)) {
          for (const opt of ctrl.options) {
            if (typeof opt?.labelKey === 'string') requiredLabelKeys.add(opt.labelKey)
            if (opt?.icon !== undefined && !ALLOWED_ICONS.has(opt.icon)) {
              addError('INVALID_ICON', `控件 "${ctrl.key}" 选项图标 "${opt.icon}" 不在 68 枚白名单内`, 'manifest.json')
            }
          }
        }
      }
    }

    // primaryActions
    if (Array.isArray(manifest.primaryActions)) {
      if (manifest.primaryActions.length > 2) {
        addError('TOO_MANY_PRIMARY_ACTIONS', 'primaryActions 最多允许 2 项', 'manifest.json')
      }
      for (const act of manifest.primaryActions) {
        if (typeof act?.tool === 'string') referencedTools.add(act.tool)
        if (typeof act?.labelKey === 'string') requiredLabelKeys.add(act.labelKey)
        if (act?.icon && !ALLOWED_ICONS.has(act.icon)) {
          addError('INVALID_ICON', `primaryActions "${act.key}" 图标 "${act.icon}" 不在白名单内`, 'manifest.json')
        }
        if (act?.activeIcon && !ALLOWED_ICONS.has(act.activeIcon)) {
          addError('INVALID_ICON', `primaryActions "${act.key}" activeIcon "${act.activeIcon}" 不在白名单内`, 'manifest.json')
        }
      }
    }

    // 校验所有控件/动作引用的工具均已列入 requiredTools
    for (const tool of referencedTools) {
      if (!declaredTools.has(tool)) {
        addError(
          'UNDECLARED_REQUIRED_TOOL',
          `styleControls/primaryActions 引用了工具 "${tool}"，但未写入 manifest.requiredTools`,
          'manifest.json'
        )
      }
    }
  }

  // 3. 校验多语种词典
  if (!builtin) {
    const msgFiles = files.filter((f) => /^messages\/[A-Za-z0-9][A-Za-z0-9_-]{0,31}\.json$/.test(f.rel))
    if (requiredLabelKeys.size > 0 && msgFiles.length === 0) {
      addWarn('MISSING_MESSAGES', 'manifest 声明了 labelKey，但缺少 messages/zh-Hans.json 词典文件')
    }
    for (const mf of msgFiles) {
      try {
        const dict = JSON.parse(readFileSync(mf.full, 'utf8'))
        if (!dict || typeof dict !== 'object' || Array.isArray(dict)) {
          addError('INVALID_MESSAGE_JSON', '词典根结构必须为键值对象', mf.rel)
        } else {
          for (const k of requiredLabelKeys) {
            if (!(k in dict)) {
              addWarn('MISSING_LABEL_KEY', `词典缺少 manifest 引用的键 "${k}"`, mf.rel)
            }
          }
        }
      } catch (err) {
        addError('INVALID_MESSAGE_JSON', `词典 JSON 解析失败: ${err.message}`, mf.rel)
      }
    }
  } else if (!fileMap.has('messages.ts')) {
    addError('MISSING_BUILTIN_MESSAGES', '仓内内置样式包缺少 messages.ts')
  }

  // 4. 校验代码入口与沙箱边界
  const codeFiles = []
  if (builtin) {
    if (!fileMap.has('index.ts')) addError('MISSING_BUILTIN_INDEX', '仓内内置样式包缺少 index.ts')
    if (!fileMap.has('Card.tsx')) addError('MISSING_BUILTIN_CARD', '仓内内置样式包缺少 Card.tsx')
    for (const f of files) {
      if (/\.(?:ts|tsx)$/.test(f.rel) && !/\.test\.tsx?$/.test(f.rel)) {
        codeFiles.push(f)
      }
    }
  } else {
    const entryFile = ENTRY_CANDIDATES.map((c) => fileMap.get(c)).find(Boolean)
    if (!entryFile) {
      addError('MISSING_ENTRY', `缺少入口文件（${ENTRY_CANDIDATES.join(' / ')}）`)
    } else if (entryFile.size > LIMITS.MAX_ENTRY_BYTES) {
      addError('ENTRY_TOO_LARGE', `入口源码体积 ${entryFile.size}B 超过 512KB 上限`, entryFile.rel)
    }
    for (const f of files) {
      if (/\.(?:ts|tsx|js|jsx|mjs)$/.test(f.rel) && !/\.test\.tsx?$/.test(f.rel)) {
        codeFiles.push(f)
      }
    }

    // 检查入口导出 Card / FocusView / SidebarView
    if (entryFile) {
      const entryText = stripCommentsAndStringsForCodeScan(readFileSync(entryFile.full, 'utf8'))
      const hasCardExport =
        /\bexport\s+(?:function|const|class|let)\s+Card\b/.test(entryText) ||
        /\bexport\s*\{[^}]*\bCard\b/.test(entryText)
      if (!hasCardExport) {
        addError('MISSING_CARD_EXPORT', '入口文件必须具名导出 Card 组件（export function Card）', entryFile.rel)
      }
      if (manifest?.views?.focus === true) {
        const hasFocus =
          /\bexport\s+(?:function|const|class|let)\s+FocusView\b/.test(entryText) ||
          /\bexport\s*\{[^}]*\bFocusView\b/.test(entryText)
        if (!hasFocus) {
          addError('MISSING_FOCUS_VIEW_EXPORT', 'manifest.views.focus 为 true，但入口未具名导出 FocusView', entryFile.rel)
        }
      }
      if (manifest?.views?.sidebar === true) {
        const hasSidebar =
          /\bexport\s+(?:function|const|class|let)\s+SidebarView\b/.test(entryText) ||
          /\bexport\s*\{[^}]*\bSidebarView\b/.test(entryText)
        if (!hasSidebar) {
          addError('MISSING_SIDEBAR_VIEW_EXPORT', 'manifest.views.sidebar 为 true，但入口未具名导出 SidebarView', entryFile.rel)
        }
      }
    }
  }

  const FORBIDDEN_JSX_RE = /<(iframe|webview|script|style|link|meta|base|object|embed|form|foreignObject)\b/gi
  const FORBIDDEN_ANCHOR_RE = /<a(?:\s|>)/g
  const FORBIDDEN_GLOBALS_RE = /\b(window|document|fetch|XMLHttpRequest|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|importScripts)\b/g
  const FORBIDDEN_DYNAMIC_RE = /\b(eval\s*\(|new\s+Function\s*\(|import\s*\()/g
  const IMPORT_SPEC_RE = /^\s*import\s+(type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/gm

  for (const cf of codeFiles) {
    const raw = readFileSync(cf.full, 'utf8')
    const scanned = stripCommentsAndStringsForCodeScan(raw)

    // 全路径硬禁项
    if (/attachShadow\s*\(/.test(scanned)) {
      addError('SHADOW_DOM_FORBIDDEN', '严禁使用 Shadow DOM (attachShadow)', cf.rel)
    }
    if (/data:image\/svg\+xml/i.test(scanned)) {
      addError('SVG_DATA_URI_FORBIDDEN', '严禁使用 data:image/svg+xml', cf.rel)
    }

    // 内置模式专查
    if (builtin) {
      if (cf.rel === 'index.ts' && /preview\.svg['"]/.test(raw) && !/preview\.svg\?url&no-inline['"]/.test(raw)) {
        addError('BUILTIN_PREVIEW_INLINE_RISK', '内置包 index.ts 导入 preview.svg 必须使用 ?url&no-inline', cf.rel)
      }
      let m
      IMPORT_SPEC_RE.lastIndex = 0
      while ((m = IMPORT_SPEC_RE.exec(scanned)) !== null) {
        const isTypeOnly = Boolean(m[1])
        const spec = m[2]
        if (spec.startsWith('@cella/cap-') && !isTypeOnly) {
          addError('G3_CAP_RUNTIME_IMPORT', `G3 违规：仅允许 import type 导入能力包 "${spec}"`, cf.rel, lineOfIndex(scanned, m.index))
        }
        if (/^\.\.\/(?!\.\.\/)/.test(spec) || /styles\/[^/]+\//.test(spec)) {
          addError('G3_CROSS_STYLE_IMPORT', `G3 违规：严禁横向导入其他样式包 "${spec}"`, cf.rel, lineOfIndex(scanned, m.index))
        }
        if (spec.includes('hostBridge')) {
          addError('G3_HOST_BRIDGE_IMPORT', 'G3 违规：样式包严禁导入 hostBridge', cf.rel, lineOfIndex(scanned, m.index))
        }
      }
    } else {
      // 外部 .cstyle 严格沙箱扫描
      let m
      IMPORT_SPEC_RE.lastIndex = 0
      while ((m = IMPORT_SPEC_RE.exec(scanned)) !== null) {
        const spec = m[2]
        if (!spec.startsWith('./') && !spec.startsWith('../') && !ALLOWED_EXTERNAL_IMPORTS.has(spec)) {
          addError(
            'FORBIDDEN_IMPORT',
            `外部 .cstyle 仅允许导入 react / @cella/style-sdk 或包内相对路径，发现 "${spec}"`,
            cf.rel,
            lineOfIndex(scanned, m.index)
          )
        }
        if (spec.startsWith('../')) {
          addError('PATH_TRAVERSAL_IMPORT', `禁止越出样式包根目录的导入 "${spec}"`, cf.rel, lineOfIndex(scanned, m.index))
        }
      }

      FORBIDDEN_GLOBALS_RE.lastIndex = 0
      while ((m = FORBIDDEN_GLOBALS_RE.exec(scanned)) !== null) {
        addError(
          'SANDBOX_FORBIDDEN_GLOBAL',
          `Worker 沙箱中禁止访问 "${m[1]}"`,
          cf.rel,
          lineOfIndex(scanned, m.index)
        )
      }

      FORBIDDEN_DYNAMIC_RE.lastIndex = 0
      while ((m = FORBIDDEN_DYNAMIC_RE.exec(scanned)) !== null) {
        addError(
          'SANDBOX_FORBIDDEN_DYNAMIC',
          `沙箱禁止动态代码执行/加载 "${m[1].trim()}"`,
          cf.rel,
          lineOfIndex(scanned, m.index)
        )
      }

      FORBIDDEN_JSX_RE.lastIndex = 0
      while ((m = FORBIDDEN_JSX_RE.exec(scanned)) !== null) {
        addError(
          'FORBIDDEN_JSX_TAG',
          `标签 <${m[1]}> 会被 @cella/remote-tree 主线程安全白名单物理丢弃`,
          cf.rel,
          lineOfIndex(scanned, m.index)
        )
      }

      FORBIDDEN_ANCHOR_RE.lastIndex = 0
      while ((m = FORBIDDEN_ANCHOR_RE.exec(scanned)) !== null) {
        addError(
          'FORBIDDEN_ANCHOR_TAG',
          '标签 <a> 会被白名单丢弃，外链请调用 props.openExternalUrl(url)',
          cf.rel,
          lineOfIndex(scanned, m.index)
        )
      }

      if (/<img(?:\s|>)/i.test(scanned)) {
        addWarn('PREFER_SDK_IMAGE', '外部 .cstyle 应使用 @cella/style-sdk 的 <Image> 原语替代原生 <img>', cf.rel)
      }

      // 检查 <Icon name="..."> 字面量图标名
      const iconUsageRe = /<Icon\b[^>]*\bname\s*=\s*['"]([^'"]+)['"]/g
      while ((m = iconUsageRe.exec(scanned)) !== null) {
        if (!ALLOWED_ICONS.has(m[1])) {
          addError(
            'INVALID_ICON',
            `<Icon name="${m[1]}"> 不在 68 枚 Hugeicons 白名单内`,
            cf.rel,
            lineOfIndex(scanned, m.index)
          )
        }
      }
    }
  }

  // 5. 校验 style.css
  const cssFile = fileMap.get('style.css')
  if (cssFile) {
    if (cssFile.size > LIMITS.MAX_STYLE_BYTES) {
      addError('CSS_TOO_LARGE', `style.css 体积 ${cssFile.size}B 超过 256KB 上限`, 'style.css')
    }
    const rawCss = readFileSync(cssFile.full, 'utf8')
    const css = stripCssComments(rawCss)

    const forbiddenAt = css.match(/@(import|namespace|layer|property|scope|page|viewport|-moz-document|view-transition)\b/i)
    if (forbiddenAt) {
      addError('CSS_FORBIDDEN_AT_RULE', `style.css 禁止使用 @${forbiddenAt[1]} 规则`, 'style.css')
    }
    if (/(?:^|[,}\s])(?:html|body)(?=[\s.{:#[>+~,])|:(?:root|host|host-context)\b/i.test(css)) {
      addError('CSS_FORBIDDEN_SELECTOR', 'style.css 禁止使用 html / body / :root / :host 全局选择器', 'style.css')
    }
    if (/data:image\/svg\+xml/i.test(css)) {
      addError('CSS_SVG_DATA_URI', 'style.css 严禁使用 data:image/svg+xml', 'style.css')
    }
    if (/url\(\s*['"]?\s*(?:https?:|javascript:)/i.test(css)) {
      addError('CSS_FORBIDDEN_URL', 'style.css 严禁引用远程 http(s) 或 javascript: URL', 'style.css')
    }
    if (/position\s*:\s*fixed\b/i.test(css)) {
      addWarn('CSS_POSITION_FIXED', '宿主安全边界会拦截 position: fixed，请改用 position: absolute', 'style.css')
    }

    // 检查本地 url(...) 资产存在性
    const urlRe = /url\(\s*['"]?([^)'"\s]+)['"]?\s*\)/gi
    let um
    while ((um = urlRe.exec(css)) !== null) {
      const target = um[1]
      if (target.startsWith('data:') || target.startsWith('#')) continue
      if (target.includes('..')) {
        addError('CSS_PATH_TRAVERSAL', `style.css url("${target}") 禁止路径穿越`, 'style.css', lineOfIndex(css, um.index))
      } else {
        const norm = target.replace(/^\.\//, '')
        if (!fileMap.has(norm)) {
          addError('CSS_MISSING_ASSET', `style.css 引用的本地资源 "${target}" 不存在`, 'style.css', lineOfIndex(css, um.index))
        }
      }
    }
  }

  // 6. 检查所有 SVG 文件安全性
  for (const f of files) {
    if (extname(f.rel).toLowerCase() !== '.svg') continue
    const svg = readFileSync(f.full, 'utf8')
    if (/<script\b/i.test(svg) || /\son[a-z]+\s*=/i.test(svg) || /javascript:/i.test(svg) || /<foreignObject\b/i.test(svg)) {
      addError('UNSAFE_SVG', 'SVG 禁止包含 <script>、事件属性 (on*)、javascript: 或 <foreignObject>', f.rel)
    }
  }

  return { ok: errors.length === 0, errors, warnings, fileCount: files.length, totalBytes }
}

function main() {
  let opts
  try {
    opts = parseArgs(process.argv.slice(2))
  } catch (err) {
    process.stderr.write(`Error: ${err.message}\n\n${USAGE}`)
    process.exit(1)
  }

  if (opts.help) {
    process.stdout.write(USAGE)
    process.exit(0)
  }

  if (!opts.packDir) {
    process.stderr.write(`Error: 请指定样式包目录 <packDir>\n\n${USAGE}`)
    process.exit(1)
  }

  const res = validatePackDir(opts.packDir, { builtin: opts.builtin })
  if (opts.json) {
    process.stdout.write(`${JSON.stringify(res, null, 2)}\n`)
    process.exit(res.ok ? 0 : 1)
  }

  for (const err of res.errors) {
    const loc = err.file ? ` (${err.file}${err.line ? `:${err.line}` : ''})` : ''
    process.stderr.write(`[ERROR] ${err.code}${loc}: ${err.message}\n`)
  }
  for (const warn of res.warnings) {
    const loc = warn.file ? ` (${warn.file}${warn.line ? `:${warn.line}` : ''})` : ''
    process.stderr.write(`[WARN]  ${warn.code}${loc}: ${warn.message}\n`)
  }

  if (res.ok) {
    process.stdout.write(
      `PASS: 静态预检通过 (${res.fileCount} files, ${res.totalBytes}B, ${res.warnings.length} warnings)\n`
    )
    process.exit(0)
  } else {
    process.stderr.write(
      `FAIL: 发现 ${res.errors.length} 个错误，${res.warnings.length} 条警告，请修复后重试\n`
    )
    process.exit(1)
  }
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  main()
}
