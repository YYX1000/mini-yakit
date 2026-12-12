const http = require('http')
const { setYakitScreenshotScroll } = require('./yakitScreenshot')

/**
 * 内部截图滚动控制端点（只绑 127.0.0.1，不对外暴露）。
 *
 * AI 侧通过引擎的 http_fuzzer 工具请求：
 *   GET http://127.0.0.1:11433/scroll?ratio=0.5
 *   GET http://127.0.0.1:11433/scroll?line=3000
 * 下一次 screenshot 会滚动到该位置；不设置时仍按 0/33/66/100% 自动分段。
 */
function startScreenshotScrollServer() {
  if (global.__yakitScreenshotScrollServer) return global.__yakitScreenshotScrollServer

  const port = Number(process.env.YAKIT_SCROLL_PORT || 11433)
  const server = http.createServer((req, res) => {
    const send = (status, payload) => {
      const body = JSON.stringify(payload)
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(body),
        Connection: 'close',
      })
      res.end(body)
    }

    try {
      if (req.method !== 'GET' && req.method !== 'POST') {
        send(405, { ok: false, error: 'method not allowed' })
        return
      }
      const url = new URL(req.url || '/', 'http://127.0.0.1')
      if (url.pathname !== '/scroll') {
        send(404, { ok: false, error: 'not found; use /scroll?ratio=0.5 or /scroll?line=3000' })
        return
      }
      const spec = {}
      if (url.searchParams.has('ratio')) spec.ratio = Number(url.searchParams.get('ratio'))
      if (url.searchParams.has('line')) spec.line = Number(url.searchParams.get('line'))
      const ok = setYakitScreenshotScroll(spec)
      send(ok ? 200 : 400, ok ? { ok: true, ...spec } : { ok: false, error: 'ratio (0-1) or line (>0) required' })
    } catch (error) {
      send(500, { ok: false, error: error?.message || String(error) })
    }
  })

  server.on('error', (error) => {
    console.error(`[screenshot-scroll] listen ${port} failed: ${error?.message || error}`)
  })
  server.listen(port, '127.0.0.1', () => {
    console.log(`[screenshot-scroll] listening on 127.0.0.1:${port}`)
  })
  global.__yakitScreenshotScrollServer = server
  return server
}

module.exports = { startScreenshotScrollServer }
