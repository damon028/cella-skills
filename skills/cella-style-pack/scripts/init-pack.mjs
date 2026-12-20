#!/usr/bin/env node
/**
 * Cella 外部 `.cstyle` 样式包零依赖脚手架（纯 Node.js ESM）。
 * 从 `assets/starter-cstyle/` 生成合规起手目录并写入指定 `packId` / `targetType` / 名称。
 */

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const STARTER_DIR = resolve(__dirname, '../assets/starter-cstyle')

const PACK_ID_RE = /^[a-z0-9][a-z0-9-]{0,31}\/[a-z0-9][a-z0-9-]{0,47}$/
const TARGET_TYPE_RE = /^[a-z][a-z0-9-]{0,63}$/
const RESERVED_SCOPES = new Set(['official', 'cella'])
const VALID_RESIZE_MODES = new Set([
  'free',
  'aspect-locked',
  'width-only',
  'proportional-and-width',
  'none'
])

const USAGE = `Usage: node scripts/init-pack.mjs <targetDir> [options]

Options:
  --pack-id <scope/slug>    唯一样式包 ID（如 acme/polaroid-note，禁止 official/* 与 cella/*）
  --target-type <type>      目标能力包类型（默认 sticky-note）
  --name-zh <text>          中文显示名（默认 "自定义便签"）
  --name-en <text>          英文显示名（默认 "Custom Sticky Note"）
  --author <name>           作者名（默认从 packId scope 派生）
  --resize-mode <mode>      free | aspect-locked | width-only | proportional-and-width | none（默认 free）
  --force                   允许写入非空目标目录
  -h, --help                显示帮助
`

function parseArgs(argv) {
  const opts = {
    targetDir: '',
    packId: 'acme/my-sticky-note',
    targetType: 'sticky-note',
    nameZh: '自定义便签',
    nameEn: 'Custom Sticky Note',
    author: '',
    resizeMode: 'free',
    force: false,
    help: false
  }

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '-h' || arg === '--help') {
      opts.help = true
    } else if (arg === '--force') {
      opts.force = true
    } else if (arg === '--pack-id') {
      opts.packId = argv[++i] ?? ''
    } else if (arg === '--target-type') {
      opts.targetType = argv[++i] ?? ''
    } else if (arg === '--name-zh') {
      opts.nameZh = argv[++i] ?? ''
    } else if (arg === '--name-en') {
      opts.nameEn = argv[++i] ?? ''
    } else if (arg === '--author') {
      opts.author = argv[++i] ?? ''
    } else if (arg === '--resize-mode') {
      opts.resizeMode = argv[++i] ?? ''
    } else if (arg.startsWith('-')) {
      throw new Error(`未知参数: ${arg}`)
    } else if (!opts.targetDir) {
      opts.targetDir = arg
    } else {
      throw new Error(`多余的位置参数: ${arg}`)
    }
  }
  return opts
}

function main() {
  let opts
  try {
    opts = parseArgs(process.argv.slice(2))
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n\n${USAGE}`)
    process.exit(1)
  }

  if (opts.help) {
    process.stdout.write(USAGE)
    process.exit(0)
  }

  if (!opts.targetDir) {
    process.stderr.write(`Error: 请指定目标目录 <targetDir>\n\n${USAGE}`)
    process.exit(1)
  }

  if (!PACK_ID_RE.test(opts.packId)) {
    process.stderr.write(
      `Error: 无效的 packId "${opts.packId}"，需匹配 <scope>/<slug>（小写字母、数字、连字符）\n`
    )
    process.exit(1)
  }

  const [scope] = opts.packId.split('/')
  if (RESERVED_SCOPES.has(scope)) {
    process.stderr.write(
      `Error: 外部 .cstyle 禁止使用保留命名空间 "${scope}/*"，请改用个人或组织 scope\n`
    )
    process.exit(1)
  }

  if (!TARGET_TYPE_RE.test(opts.targetType)) {
    process.stderr.write(
      `Error: 无效的 targetType "${opts.targetType}"，需为 kebab-case（如 sticky-note）\n`
    )
    process.exit(1)
  }

  if (!VALID_RESIZE_MODES.has(opts.resizeMode)) {
    process.stderr.write(`Error: 无效的 resizeMode "${opts.resizeMode}"\n`)
    process.exit(1)
  }

  if (!existsSync(STARTER_DIR)) {
    process.stderr.write(`Error: 找不到样板目录 ${STARTER_DIR}\n`)
    process.exit(1)
  }

  const outDir = resolve(process.cwd(), opts.targetDir)
  if (existsSync(outDir) && !opts.force) {
    const entries = readdirSync(outDir)
    if (entries.length > 0) {
      process.stderr.write(`Error: 目标目录非空 (${outDir})，如需覆盖请追加 --force\n`)
      process.exit(1)
    }
  }

  mkdirSync(outDir, { recursive: true })
  cpSync(STARTER_DIR, outDir, { recursive: true })

  const manifestPath = resolve(outDir, 'manifest.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  manifest.packId = opts.packId
  manifest.targetType = opts.targetType
  manifest.name = {
    'zh-Hans': opts.nameZh,
    en: opts.nameEn
  }
  manifest.author = opts.author || scope
  manifest.geometry.resizeMode = opts.resizeMode
  if (opts.resizeMode === 'aspect-locked') {
    manifest.geometry.aspectRatio = 1
  } else {
    delete manifest.geometry.aspectRatio
  }

  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')

  process.stdout.write(
    [
      `已初始化 Cella 样式包骨架：${outDir}`,
      `  packId:      ${manifest.packId}`,
      `  targetType:  ${manifest.targetType}`,
      `  resizeMode:  ${manifest.geometry.resizeMode}`,
      '',
      '下一步：',
      `  1. 按需编辑 ${outDir}/entry.tsx、style.css、manifest.json 与 preview.svg`,
      `  2. 静态预检：node "${resolve(__dirname, 'validate-pack.mjs')}" "${outDir}"`,
      `  3. 离线打包：node "${resolve(__dirname, 'pack.mjs')}" "${outDir}"`
    ].join('\n') + '\n'
  )
}

main()
