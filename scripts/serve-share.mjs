// 局域网共享：在 127.0.0.1 上启动项目自带的 Edit3D 服务，
// 再用 0.0.0.0 上的反向代理暴露给局域网。
// 不能直接用静态文件服务器：应用启动需要 POST /__edit3d/initialize 与存档接口。
import { createServer, request as httpRequest } from 'node:http'
import { spawn } from 'node:child_process'
import { access, readFile, writeFile } from 'node:fs/promises'
import { watch } from 'node:fs'
import { resolve, join } from 'node:path'
import { networkInterfaces } from 'node:os'
import { parseArgs } from 'node:util'
import readline from 'node:readline'

const root = resolve(import.meta.dirname, '..')
const serverEntry = join(root, 'dist', 'server.mjs')
const publicDir = join(root, 'dist', 'public')
const dataDir = join(root, 'data')
const stateFile = join(dataDir, 'edit3d.state.json')
const runtimeFile = join(root, 'dist', 'project-runtime.json')

const { values } = parseArgs({
  options: {
    port: { type: 'string' },
    host: { type: 'string' },
  },
})
const publicPort = values.port !== undefined ? Number(values.port) : Number(process.env.PORT || 8080)
const publicHost = values.host || '0.0.0.0'
if (!Number.isInteger(publicPort) || publicPort < 0 || publicPort > 65535) {
  console.error(`端口无效：${values.port ?? process.env.PORT}`)
  process.exit(1)
}

await access(serverEntry).catch(() => {
  console.error('找不到 dist/server.mjs，请先运行 npm run build。')
  process.exit(1)
})
await access(publicDir).catch(() => {
  console.error('找不到 dist/public，请先运行 npm run build。')
  process.exit(1)
})

// 同步 state 文件的 sourceRevision 与 runtimeFile 的 codeRevision，避免 409 CODE_CHANGED
async function syncRevision() {
  try {
    const runtimeRaw = await readFile(runtimeFile, 'utf8')
    const { codeRevision } = JSON.parse(runtimeRaw)
    if (codeRevision) {
      try {
        const stateRaw = await readFile(stateFile, 'utf8')
        const state = JSON.parse(stateRaw)
        if (state.sourceRevision !== codeRevision) {
          state.sourceRevision = codeRevision
          await writeFile(stateFile, JSON.stringify(state, null, 2))
          console.log(`[sync] 同步 edit3d.state.json sourceRevision -> ${codeRevision.slice(0, 8)}`)
        }
      } catch {
        // state file may not exist yet
      }
    }
  } catch (e) {
    // runtimeFile read error ignored
  }
}

await syncRevision()

// 1. 真实的 Edit3D 服务只监听本机随机端口，避免端口冲突。
let internal = null
let internalPort = 0
let isRestarting = false

function startInternal() {
  return new Promise((resolvePort, reject) => {
    internal = spawn(process.execPath, [serverEntry, '--data-dir', dataDir], {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    internal.stderr.on('data', (chunk) => process.stderr.write(`[server] ${chunk}`))

    const timer = setTimeout(() => reject(new Error('内置服务启动超时')), 15000)
    const lines = readline.createInterface({ input: internal.stdout })
    lines.on('line', (line) => {
      process.stdout.write(`[server] ${line}\n`)
      const match = line.match(/Edit3D: http:\/\/localhost:(\d+)\//)
      if (match) {
        clearTimeout(timer)
        lines.close()
        internalPort = Number(match[1])
        resolvePort(internalPort)
      }
    })
    internal.once('exit', (code) => {
      clearTimeout(timer)
      if (!isRestarting) {
        console.log(`[server] 内置服务退出（code ${code}），局域网代理一并停止。`)
        if (proxyServer) proxyServer.close()
        process.exit(code ?? 0)
      }
    })
  })
}

internalPort = await startInternal().catch((error) => {
  console.error(error.message)
  if (internal) internal.kill()
  process.exit(1)
})

// 监听 runtimeFile 变化，代码重新 build 时自动热重载内部进程并同步 revision
let reloadTimer = null
try {
  watch(runtimeFile, () => {
    if (reloadTimer) clearTimeout(reloadTimer)
    reloadTimer = setTimeout(async () => {
      console.log('[hot-reload] 检测到构建更新，正在重启内置 Edit3D 服务...')
      isRestarting = true
      await syncRevision()
      if (internal) {
        internal.kill()
      }
      try {
        await startInternal()
        isRestarting = false
        console.log(`[hot-reload] 内置 Edit3D 服务已重启，监听端口: ${internalPort}`)
      } catch (err) {
        console.error('[hot-reload] 重启失败:', err.message)
      }
    }, 500)
  })
} catch {
  // watch not supported
}

// 2. 对外反向代理：保留原始路径、请求体和头，只把 Host / Origin 改写为
//    内置服务认可的 localhost，从而通过 Edit3D 的防跨站校验。
function proxy(req, res) {
  if (!internalPort) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('服务启动中，请稍候刷新...')
    return
  }
  const headers = { ...req.headers }
  headers.host = `127.0.0.1:${internalPort}`
  if (headers.origin) headers.origin = `http://127.0.0.1:${internalPort}`
  headers['x-forwarded-for'] = req.socket.remoteAddress ?? ''
  const upstream = httpRequest({
    host: '127.0.0.1',
    port: internalPort,
    method: req.method,
    path: req.url,
    headers,
  }, (up) => {
    const responseHeaders = { ...up.headers }
    if (responseHeaders.location) {
      responseHeaders.location = responseHeaders.location
        .split(`http://127.0.0.1:${internalPort}`)
        .join(`http://${req.headers.host}`)
    }
    res.writeHead(up.statusCode ?? 502, responseHeaders)
    up.pipe(res)
  })
  upstream.on('error', (error) => {
    if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end(`局域网代理失败：${error.message}`)
  })
  req.pipe(upstream)
}

const proxyServer = createServer(proxy)
proxyServer.on('clientError', (_error, socket) => {
  if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n')
})
proxyServer.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE'
    ? `端口 ${publicPort} 已被占用，请换一个端口：npm run share -- --port 8081`
    : `局域网服务启动失败：${error.message}`)
  if (internal) internal.kill()
  process.exit(1)
})
proxyServer.listen(publicPort, publicHost, () => {
  const port = proxyServer.address().port
  console.log('\n========================================')
  console.log(' Bottled Skies · 一罐天空已启动，局域网内其他设备可访问')
  console.log('========================================')
  console.log(` 本机访问:   http://localhost:${port}/`)
  for (const list of Object.values(networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(` 局域网访问: http://${net.address}:${port}/`)
      }
    }
  }
  console.log('========================================')
  console.log(' 提示：如果其他设备打不开，请允许 Node.js 通过 Windows 防火墙。')
  console.log(' 停止服务：Ctrl+C\n')
})

function shutdown() {
  proxyServer.close()
  if (internal) internal.kill()
  process.exit(0)
}
process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
