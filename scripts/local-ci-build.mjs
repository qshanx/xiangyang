import { createHash } from 'node:crypto'
import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const frontendSharedSources = Object.freeze([
  'backend/src/learning-core/learning-report/public/v1/learning-report.interface.ts',
  'backend/src/learning-core/public/v1/coach-agent-ui.ts',
  'backend/src/learning-core/coach-agent/diagram',
  'backend/src/student/photo-study/photo-agent-contract.ts',
  'backend/src/student/photo-study/photo-choice-options.ts',
])

const digest = value => createHash('sha256').update(value).digest('hex')
const implementation = digest(readFileSync(new URL(import.meta.url)))
function filesHash(root, names) {
  const hash = createHash('sha256')
  function visit(name) {
    const path = join(root, name)
    hash.update(`${name}\0`)
    if (!existsSync(path)) { hash.update('missing\0'); return }
    const info = lstatSync(path)
    if (info.isSymbolicLink()) throw Error(`构建输入/产物不支持符号链接: ${name}`)
    if (info.isDirectory()) {
      hash.update('directory\0')
      for (const child of readdirSync(path).sort()) visit(join(name, child))
    } else if (info.isFile()) {
      hash.update(`${info.size}\0`).update(readFileSync(path))
    } else throw Error(`不支持的构建文件: ${name}`)
  }
  for (const name of names.sort()) visit(name)
  return hash.digest('hex')
}

export function buildInputs(root, component, environment = process.env, toolchain = process.version) {
  const directory = join(root, component)
  // tsconfig.node.json emits this declaration next to vite.config.ts on first build.
  const names = readdirSync(directory).filter(name => /^(?:package(?:-lock)?\.json|tsconfig.*\.json|nest-cli\.json|vite\.config\.[cm]?[jt]s|.*\.d\.ts|index\.html)$/.test(name))
    .filter(name => component !== 'frontend' || name !== 'vite.config.d.ts')
  names.push('src', ...(component === 'backend' ? ['prisma/schema.prisma'] : ['public']))
  // Do not read or retain configuration secrets. Nanosecond metadata detects
  // local env-file replacement/editing, including changes with restored mtime.
  const envFiles = component === 'frontend' ? readdirSync(directory).filter(name => /^\.env(?:\.|$)/.test(name) && name !== '.env.example').sort().map(name => {
    const s = statSync(join(directory, name), { bigint: true })
    return [name, s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].map(String)
  }) : []
  const buildEnv = Object.entries(environment).filter(([key]) => /^(VITE_|NODE_ENV$|NODE_OPTIONS$|BROWSERSLIST_ENV$|TZ$)/.test(key)).sort(([a], [b]) => a.localeCompare(b))
  return digest(JSON.stringify({ implementation, component, files: filesHash(directory, names), external: component === 'frontend' ? filesHash(root, [...frontendSharedSources]) : null, envFiles, buildEnv, toolchain, platform: process.platform, arch: process.arch }))
}

function sourceFiles(path) {
  if (!existsSync(path)) return []
  const entry = lstatSync(path)
  if (entry.isFile()) return [path]
  if (!entry.isDirectory()) return []
  return readdirSync(path, { withFileTypes: true }).flatMap(entry => {
    const child = join(path, entry.name)
    if (entry.isDirectory()) return sourceFiles(child)
    return entry.isFile() ? [child] : []
  })
}

function containsPath(directory, target) {
  const path = relative(directory, target)
  return path !== '..' && !path.startsWith('..' + sep) && !isAbsolute(path)
}

function assertFrontendSharedImports(root, ts) {
  const frontend = join(root, 'frontend')
  const inputs = [
    ...sourceFiles(join(frontend, 'src')),
    ...sourceFiles(join(frontend, 'vite.config.ts')),
    ...frontendSharedSources.flatMap(path => sourceFiles(join(root, path))),
  ]
  const missing = new Set()
  for (const file of inputs.filter(path => /\.(?:[cm]?[jt]sx?|vue)$/.test(path))) {
    const source = readFileSync(file, 'utf8')
    const scripts = file.endsWith('.vue')
      ? Array.from(source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi), match => match[1])
      : [source]
    for (const script of scripts) {
      for (const { fileName: specifier } of ts.preProcessFile(script, true, true).importedFiles) {
        if (!/^\.{1,2}\//.test(specifier)) continue
        const target = resolve(dirname(file), specifier)
        if (containsPath(frontend, target)) continue
        const declaration = containsPath(root, target)
          ? ts.resolveModuleName(specifier, file, { moduleResolution: ts.ModuleResolutionKind.Bundler }, ts.sys).resolvedModule
          : undefined
        if (!declaration || !frontendSharedSources.some(path => containsPath(join(root, path), declaration.resolvedFileName))) {
          missing.add(`${relative(root, file)} → ${specifier}`)
        }
      }
    }
  }
  if (missing.size) {
    throw Error(`前端共享依赖未进入源码归档及构建缓存：\n${[...missing].sort().join('\n')}\n把依赖移入 frontend/，或将可供浏览器使用的共享源码加入 scripts/local-ci-build.mjs 的 frontendSharedSources。不要加入后端服务或私有文件。`)
  }
}

export function cachedBuild({ root, component, cacheRoot = join(root, '.runtime/build-cache'), install = false, environment = process.env, toolchain, build, log = console.log }) {
  if (!['backend', 'frontend'].includes(component)) throw Error('构建范围只能是 backend 或 frontend')
  const started = Date.now()
  const directory = join(root, component)
  const output = join(directory, 'dist')
  const entry = component === 'backend' ? 'main.js' : 'index.html'
  const cache = join(cacheRoot, component)
  const lock = `${cache}.lock`
  mkdirSync(cacheRoot, { recursive: true })
  try { mkdirSync(lock) } catch (error) {
    if (error.code === 'EEXIST') throw Error(`已有 ${component} 构建或未清理的构建锁: ${lock}`)
    throw error
  }
  const temporary = `${cache}.next-${process.pid}`
  try {
    writeFileSync(join(lock, 'owner.json'), JSON.stringify({ pid: process.pid, root }))
    const tools = toolchain ?? `${process.version}/${execFileSync('npm', ['--version'], { encoding: 'utf8' }).trim()}`
    const key = buildInputs(root, component, environment, tools)
    let previous
    try { previous = JSON.parse(readFileSync(join(cache, 'manifest.json'), 'utf8')) } catch {}
    if (previous?.key === key && existsSync(join(cache, 'dist', entry)) && previous.output === filesHash(cache, ['dist'])) {
      if (!existsSync(join(output, entry)) || filesHash(directory, ['dist']) !== previous.output) {
        rmSync(output, { recursive: true, force: true })
        cpSync(join(cache, 'dist'), output, { recursive: true })
      }
      if (buildInputs(root, component, environment, tools) !== key) throw Error('恢复缓存期间输入发生变化，请重新构建')
      log(`复用 ${component} 构建（${Date.now() - started} ms）`)
      return { cached: true, elapsedMs: Date.now() - started }
    }
    // A failed attempt must not leave a reusable success stamp.
    rmSync(join(cache, 'manifest.json'), { force: true })
    log(`构建 ${component}：输入变化、首次构建或缓存损坏`)
    if (build) build()
    else {
      if (install) execFileSync('npm', ['ci', '--include=dev', '--prefer-offline', '--no-audit', '--no-fund'], { cwd: directory, env: environment, stdio: 'inherit' })
      if (component === 'frontend') {
        const manifest = join(directory, 'package.json')
        const { dependencies, devDependencies } = JSON.parse(readFileSync(manifest, 'utf8'))
        if (devDependencies?.typescript || dependencies?.typescript) {
          const ts = createRequire(manifest)('typescript')
          assertFrontendSharedImports(root, ts)
        }
      }
      execFileSync('npm', ['run', 'build'], { cwd: directory, env: environment, stdio: 'inherit' })
    }
    if (!existsSync(join(output, entry))) throw Error(`${component} 构建未生成 dist/${entry}`)
    if (buildInputs(root, component, environment, tools) !== key) throw Error('构建期间输入发生变化，请重新构建')
    const beforeCopy = filesHash(directory, ['dist'])
    mkdirSync(temporary)
    cpSync(output, join(temporary, 'dist'), { recursive: true })
    if (buildInputs(root, component, environment, tools) !== key) throw Error('保存缓存期间输入发生变化，请重新构建')
    const outputHash = filesHash(temporary, ['dist'])
    if (beforeCopy !== outputHash || filesHash(directory, ['dist']) !== outputHash) throw Error('构建产物正在被其他进程修改，请停止并发编译后重试')
    writeFileSync(join(temporary, 'manifest.json'), JSON.stringify({ key, output: outputHash }))
    rmSync(cache, { recursive: true, force: true })
    renameSync(temporary, cache)
    log(`完成 ${component} 构建（${Date.now() - started} ms）`)
    return { cached: false, elapsedMs: Date.now() - started }
  } finally {
    rmSync(temporary, { recursive: true, force: true })
    rmSync(lock, { recursive: true, force: true })
  }
}

function stageFrontendSources(root, revision, target) {
  const sha = execFileSync('git', ['rev-parse', '--verify', '--end-of-options', revision + '^{commit}'], {
    cwd: root, encoding: 'utf8',
  }).trim()
  const temporary = mkdtempSync(join(target, '.frontend-source-'))
  const archive = join(temporary, 'source.tar')
  try {
    const fd = openSync(archive, 'wx', 0o600)
    try {
      execFileSync('git', ['archive', sha, 'frontend', ...frontendSharedSources], {
        cwd: root, stdio: ['ignore', fd, 'inherit'],
      })
    } finally {
      closeSync(fd)
    }
    execFileSync('tar', ['-xf', archive, '-C', target], { stdio: 'inherit' })
  } finally {
    rmSync(temporary, { recursive: true, force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const [command, ...args] = process.argv.slice(2)
    if (command === '--stage-frontend-source') {
      const [revision, target] = args
      if (args.length !== 2) throw Error('用法: local-ci-build.mjs --stage-frontend-source <部署提交> <已创建的解包目录>')
      stageFrontendSources(fileURLToPath(new URL('../', import.meta.url)), revision, resolve(target))
    } else if (command === '--check-frontend-shared-imports') {
      if (args.length !== 1) throw Error('用法: local-ci-build.mjs --check-frontend-shared-imports <源码目录>')
      const ts = createRequire(new URL('../backend/package.json', import.meta.url))('typescript')
      assertFrontendSharedImports(resolve(args[0]), ts)
    } else {
      const [cacheRoot, flag] = args
      if (args.length > 2 || (flag && flag !== '--install')) throw Error('用法: local-ci-build.mjs backend|frontend [缓存目录 [--install]]')
      cachedBuild({ root: process.cwd(), component: command, cacheRoot, install: flag === '--install' })
    }
  } catch (error) { console.error(error.message); process.exitCode = 1 }
}
