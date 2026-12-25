import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebSocketServer } from 'ws'
import { openSession } from './presage.js'

const PORT = Number(process.env.PORT ?? 5177)
const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url))
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' }
const HOSTS = [`localhost:${PORT}`, `127.0.0.1:${PORT}`]
const HEADER = 12 // float64 timestamp in microseconds, uint16 width, uint16 height
const MAX_FRAME = HEADER + 1280 * 720 * 4

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost')
  const file = join(PUBLIC, normalize(pathname === '/' ? '/index.html' : pathname))
  try {
    if (!HOSTS.includes(req.headers.host) || !file.startsWith(PUBLIC)) throw new Error('not allowed')
    const body = await readFile(file)
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(body)
  } catch {
    res.writeHead(404).end('Not found')
  }
})

// Other websites can reach localhost too, so only this game's own page may use the camera session.
const sockets = new WebSocketServer({
  server,
  maxPayload: MAX_FRAME,
  verifyClient: ({ origin, req }) => HOSTS.includes(req.headers.host) && HOSTS.some(h => origin === `http://${h}`),
})

let busy = false
sockets.on('connection', async socket => {
  const send = message => socket.readyState === socket.OPEN && socket.send(JSON.stringify(message))
  const fail = (code, message) => { send({ type: 'error', code, message }); socket.close() }
  const apiKey = process.env.PRESAGE_API_KEY?.trim()
  if (!apiKey) return fail('no-key', 'PRESAGE_API_KEY is empty')
  if (busy) return fail('busy', 'The game is already open in another tab')

  busy = true
  let session
  const closed = new Promise(resolve => socket.once('close', resolve))
  socket.on('error', () => {})
  socket.on('message', (data, isBinary) => {
    if (!session || !isBinary || data.length < HEADER) return
    const width = data.readUInt16LE(8), height = data.readUInt16LE(10)
    if (!width || !height || data.length !== HEADER + width * height * 4) return
    try {
      session.frame(data.subarray(HEADER), width, height, data.readDoubleLE(0))
    } catch (error) {
      send({ type: 'error', code: error.code, message: error.message })
    }
  })
  try {
    session = await openSession({ apiKey, send })
    await closed
  } catch (error) {
    fail(error.code, error.message)
  } finally {
    await session?.close().catch(error => console.error('Could not close the session:', error.message))
    busy = false
  }
})

server.listen(PORT, () => console.log(`Dummy is ready: http://localhost:${PORT}`))
