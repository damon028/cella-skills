#!/usr/bin/env node
/**
 * Cella `.cstyle` 打包桥接脚本（零依赖纯 Node.js ESM）。
 * 1. 先执行技能包自带 `validate-pack.mjs` 静态预检；
 * 2. 自动定位本地 Cella 主仓 `scripts/pack-cstyle.mjs` 并注入 `@cella/*` 路径别名解析，
 *    执行 `esbuild + lightningcss + DOMPurify` 完整权威打包。
 */

import { existsSync, realpathSync, statSync } from 'node:fs'
import * as nodeModule from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { validatePackDir } from './validate-pack.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))

const USAGE = `Usage: node scripts/pack.mjs <sourceDir> [options]

Options:
  -o, --out <file>          输出 .cstyle 路径（默认 ./<scope>--<slug>.cstyle）
  --entry <file>            显式指定入口文件（相对 sourceDir）
  --cella-root <dir>        显式指定本地 Cella 源码仓根目录（也可设置环境变量 CELLA_REPO）
  --skip-validate           跳过静态预检直接调用权威打包器
  --allow-reserved-scope    仅内部测试：放行 official/* / cella/*
  -h, --help                显示帮助
`

function parseArgs(argv) {
  const opts = {
    sourceDir: '',
    outFile: '',
    entryFile: '',
    cellaRoot: '',
    skipValidate: false,
    allowReservedScope: false,
    help: false
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '-h' || arg === '--help') opts.help = true
    else if (arg === '-o' || arg === '--out') opts.outFile = argv[++i] ?? ''
    else if (arg === '--entry') opts.entryFile = argv[++i] ?? ''
    else if (arg === '--cella-root') opts.cellaRoot = argv[++i] ?? ''
    else if (arg === '--skip-validate') opts.skipValidate = true
    else if (arg === '--allow-reserved-scope') opts.allowReservedScope = true
    else if (arg.startsWith('-')) throw new Error(`未知参数: ${arg}`)
    else if (!opts.sourceDir) opts.sourceDir = arg
    else throw new Error(`多余的位置参数: ${arg}`)
  }
  return opts
}

function locateCellaPacker(explicitRoot) {
  const candidates = []
  if (explicitRoot) candidates.push(resolve(explicitRoot))
  if (process.env.CELLA_REPO) candidates.push(resolve(process.env.CELLA_REPO))

  let cur = process.cwd()
  for (let depth = 0; depth < 6; depth++) {
    candidates.push(cur)
    const parent = dirname(cur)
    if (parent === cur) break
    cur = parent
  }

  const seen = new Set()
  for (const root of candidates) {
    if (seen.has(root)) continue
    seen.add(root)
    const script = resolve(root, 'scripts/pack-cstyle.mjs')
    if (existsSync(script)) {
      return { root, script }
    }
  }
  return null
}

function resolveTsFileCandidate(basePath) {
  const tries = basePath.endsWith('.ts')
    ? [basePath]
    : [`${basePath}.ts`, `${basePath}/index.ts`]
  for (const p of tries) {
    if (existsSync(p) && statSync(p).isFile()) {
      return p
    }
  }
  return null
}

function registerCellaWorkspaceHooks(cellaRoot) {
  if (typeof nodeModule.registerHooks !== 'function') {
    throw new Error(
      `需要 Node.js >= 22.15（支持 module.registerHooks 与原生 TypeScript 类型剥离）；当前为 ${process.version}`
    )
  }

  const aliasRoots = [
    ['@cella/port-contracts', resolve(cellaRoot, 'src/port-contracts')],
    ['@cella/canvas-kernel/public', resolve(cellaRoot, 'src/canvas-kernel/public')],
    ['@cella/canvas-kernel', resolve(cellaRoot, 'src/canvas-kernel')],
    ['@cella/remote-tree', resolve(cellaRoot, 'src/remote-tree')],
    ['@cella/style-sdk', resolve(cellaRoot, 'src/style-sdk')]
  ]

  nodeModule.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (context.parentURL?.includes('/node_modules/')) {
        return nextResolve(specifier, context)
      }
      for (const [prefix, targetDir] of aliasRoots) {
        if (specifier === prefix || specifier.startsWith(`${prefix}/`)) {
          const rest = specifier === prefix ? '' : specifier.slice(prefix.length + 1)
          const hit = resolveTsFileCandidate(rest ? resolve(targetDir, rest) : targetDir)
          if (hit) {
            return {
              url: pathToFileURL(hit).href,
              format: 'module-typescript',
              shortCircuit: true
            }
          }
        }
      }
      if (
        (specifier.startsWith('./') || specifier.startsWith('../')) &&
        context.parentURL?.startsWith('file:')
      ) {
        const parentDir = dirname(fileURLToPath(context.parentURL))
        if (!/\.(?:js|mjs|cjs|json)$/.test(specifier)) {
          const hit = resolveTsFileCandidate(resolve(parentDir, specifier))
          if (hit) {
            return {
              url: pathToFileURL(hit).href,
              format: 'module-typescript',
              shortCircuit: true
            }
          }
        }
      }
      return nextResolve(specifier, context)
    }
  })
}

async function main() {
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

  if (!opts.sourceDir) {
    process.stderr.write(`Error: 请指定样式包源码目录 <sourceDir>\n\n${USAGE}`)
    process.exit(1)
  }

  const origCwd = process.cwd()
  const resolvedSource = resolve(origCwd, opts.sourceDir)
  const absSource = existsSync(resolvedSource) ? realpathSync(resolvedSource) : resolvedSource

  if (!opts.skipValidate) {
    const check = validatePackDir(absSource, { builtin: opts.allowReservedScope })
    for (const err of check.errors) {
      const loc = err.file ? ` (${err.file}${err.line ? `:${err.line}` : ''})` : ''
      process.stderr.write(`[ERROR] ${err.code}${loc}: ${err.message}\n`)
    }
    for (const warn of check.warnings) {
      const loc = warn.file ? ` (${warn.file}${warn.line ? `:${warn.line}` : ''})` : ''
      process.stderr.write(`[WARN]  ${warn.code}${loc}: ${warn.message}\n`)
    }
    if (!check.ok) {
      process.stderr.write(`静态预检未通过（${check.errors.length} 个错误），已中止打包。\n`)
      process.exit(1)
    }
  }

  const found = locateCellaPacker(opts.cellaRoot)
  if (!found) {
    process.stderr.write(
      [
        '未在本机找到 Cella 源码仓的 scripts/pack-cstyle.mjs。',
        '你的样式包已通过技能包静态预检！如需生成最终 .cstyle 归档，请任选以下方式：',
        '  1. 通过 --cella-root /path/to/Cella 指定本机 Cella 仓库路径；',
        '  2. 或设置环境变量 CELLA_REPO=/path/to/Cella 后重新运行本脚本；',
        '  3. 或直接在 Cella 仓库内执行：node scripts/pack-cstyle.mjs <sourceDir> -o <out.cstyle>'
      ].join('\n') + '\n'
    )
    process.exit(2)
  }

  try {
    registerCellaWorkspaceHooks(found.root)
    const packer = await import(pathToFileURL(found.script).href)
    const passArgs = [absSource]
    if (opts.outFile) passArgs.push('-o', resolve(origCwd, opts.outFile))
    if (opts.entryFile) passArgs.push('--entry', opts.entryFile)
    if (opts.allowReservedScope) passArgs.push('--allow-reserved-scope')

    const code = await packer.runCli(passArgs, {
      stdout: (line) => process.stdout.write(`${line}\n`),
      stderr: (line) => process.stderr.write(`${line}\n`),
      cwd: origCwd
    })
    process.exit(code)
  } catch (err) {
    process.stderr.write(`调用 Cella 打包器失败: ${err instanceof Error ? err.stack || err.message : String(err)}\n`)
    process.exit(1)
  }
}

await main()
