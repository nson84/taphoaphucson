import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const executable = fileURLToPath(new URL(
  '../src-tauri/target/x86_64-pc-windows-msvc/debug/phuc-son-desktop.exe',
  import.meta.url,
))
const errorMessage = 'Tiến trình Rust của bản web thử không phản hồi'
const requestLimit = 128 * 1024
const uploadLimit = Math.ceil(5 * 1024 * 1024 / 3) * 4 + requestLimit
const uploadCommands = new Set(['preview_import_products', 'preview_save_product_image', 'preview_bank_qr_update'])

function startWorker() {
  const worker = spawn(executable, ['--web-preview'], {
    stdio: ['pipe', 'pipe', 'inherit'],
    windowsHide: true,
  })
  const waiting = new Map()
  let nextId = 0
  let stopped = false

  function stop() {
    stopped = true
    for (const done of waiting.values()) done({ error: errorMessage })
    waiting.clear()
  }

  worker.on('error', stop)
  worker.on('close', stop)
  worker.stdin.on('error', stop)
  createInterface({ input: worker.stdout }).on('line', (line) => {
    let result
    try {
      result = JSON.parse(line)
    } catch {
      stop()
      worker.stdin.end()
      return
    }
    const done = waiting.get(result.id)
    waiting.delete(result.id)
    done?.(result)
  })

  return {
    invoke(command, args) {
      if (stopped) return Promise.resolve({ error: errorMessage })
      return new Promise((resolve) => {
        const id = ++nextId
        waiting.set(id, resolve)
        worker.stdin.write(JSON.stringify({ id, command, args }) + '\n')
      })
    },
    close() {
      stop()
      worker.stdin.end()
    },
  }
}

function send(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(body))
}

export function posWebPreview() {
  return {
    name: 'pos-web-preview',
    apply: 'serve',
    configureServer(server) {
      const worker = startWorker()
      server.httpServer?.once('close', () => worker.close())
      server.middlewares.use('/__pos_preview/invoke', async (request, response) => {
        const { host, origin, 'content-type': contentType } = request.headers
        const local = request.socket.remoteAddress === '127.0.0.1'
        if (!local || !/^127\.0\.0\.1:\d+$/.test(host) || origin !== `http://${host}`) {
          return send(response, 403, { error: 'Chỉ mở bản web thử qua 127.0.0.1' })
        }
        if (request.method !== 'POST' || contentType !== 'application/json') {
          return send(response, 415, { error: 'Yêu cầu web thử cần JSON' })
        }

        const upload = request.headers['x-pos-upload'] === '1'
        const limit = upload ? uploadLimit : requestLimit
        const chunks = []
        let length = 0
        try {
          for await (const chunk of request) {
            length += chunk.length
            if (length <= limit) chunks.push(chunk)
          }
        } catch {
          return
        }
        if (length > limit) {
          return send(response, 413, { error: 'Yêu cầu web thử vượt giới hạn kích thước' })
        }

        let input
        try {
          input = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        } catch {
          return send(response, 400, { error: 'Yêu cầu web thử không hợp lệ' })
        }
        if (typeof input?.command !== 'string' || !input.args || Array.isArray(input.args) ||
            typeof input.args !== 'object') {
          return send(response, 400, { error: 'Lệnh web thử không hợp lệ' })
        }
        if (upload && !uploadCommands.has(input.command)) {
          return send(response, 400, { error: 'Lệnh tải tệp không hợp lệ' })
        }

        const { data, error } = await worker.invoke(input.command, input.args)
        if (error) return send(response, error === errorMessage ? 503 : 400, { error })
        return send(response, 200, { data })
      })
    },
  }
}
