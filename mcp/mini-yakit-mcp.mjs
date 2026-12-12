#!/usr/bin/env node
/**
 * mini-yakit MCP 代理（stdio）。
 *
 * AI 客户端启动本进程；本进程再连接 Yakit 引擎自带的 MCP HTTP 服务，
 * 只暴露本项目需要的 5 个工具：
 *   - create_web_fuzzer_tabs
 *   - execute_web_fuzzer_tab
 *   - screenshot（支持 ratio / line；不传参数时一次返回 4 张图）
 *   - query_web_fuzzer_execution_result
 *   - close_web_fuzzer_tabs
 *
 * 环境变量：
 *   YAKIT_MCP_URL   引擎 MCP 地址，默认 http://127.0.0.1:11432/mcp
 *   YAKIT_SCROLL_URL 引擎网络内的滚动控制端点，默认 127.0.0.1:11433
 */
import readline from 'node:readline'

const ENGINE_URL = process.env.YAKIT_MCP_URL || 'http://127.0.0.1:11432/mcp'
const SCROLL_HOST = (() => {
  try {
    const url = new URL(process.env.YAKIT_SCROLL_URL || 'http://127.0.0.1:11433')
    return url.host
  } catch {
    return '127.0.0.1:11433'
  }
})()

let engineSession = ''
let engineInitPromise = null
let engineNextId = 1

function log(...args) {
  console.error('[mini-yakit-mcp]', ...args)
}

function parseSse(text) {
  const out = []
  for (const block of text.split(/\n\n/)) {
    const data = block
      .split(/\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .join('')
    if (data) out.push(data)
  }
  return out
}

function unwrap(payload) {
  const list = Array.isArray(payload) ? payload : [payload]
  for (const item of list) {
    if (item && item.result) return item.result
  }
  for (const item of list) {
    if (item && item.error) throw new Error(item.error.message || JSON.stringify(item.error))
  }
  return undefined
}

async function engineRpc(method, params, withId = true) {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  }
  if (engineSession) headers['Mcp-Session-Id'] = engineSession
  const body = { jsonrpc: '2.0', method }
  if (withId) body.id = engineNextId++
  if (params !== undefined) body.params = params
  const response = await fetch(ENGINE_URL, { method: 'POST', headers, body: JSON.stringify(body) })
  const session = response.headers.get('mcp-session-id')
  if (session) engineSession = session
  const text = await response.text()
  if (!text) return null
  const contentType = response.headers.get('content-type') || ''
  return contentType.includes('text/event-stream')
    ? parseSse(text).map((message) => JSON.parse(message))
    : JSON.parse(text)
}

async function ensureEngine() {
  if (!engineInitPromise) {
    engineInitPromise = (async () => {
      unwrap(
        await engineRpc('initialize', {
          protocolVersion: '2025-06-18',
          capabilities: {},
          clientInfo: { name: 'mini-yakit-proxy', version: '1.0.0' },
        }),
      )
      await engineRpc('notifications/initialized', undefined, false)
    })().catch((error) => {
      engineInitPromise = null
      throw error
    })
  }
  return engineInitPromise
}

async function engineTool(name, args) {
  await ensureEngine()
  return unwrap(await engineRpc('tools/call', { name, arguments: args || {} }))
}

/** 通过引擎 http_fuzzer 调容器内的滚动控制端点（仍然只暴露 11432） */
async function setScroll(spec) {
  const query = spec.line ? `line=${encodeURIComponent(spec.line)}` : `ratio=${encodeURIComponent(spec.ratio)}`
  const request = [
    `GET /scroll?${query} HTTP/1.1`,
    `Host: ${SCROLL_HOST}`,
    'Connection: close',
    '',
    '',
  ].join('\r\n')
  await engineTool('http_fuzzer', { request, isHttps: false, fuzzTagMode: 'close' })
}

function labelOf(ratio) {
  if (ratio === 0) return '顶部 0%'
  if (ratio === 1) return '底部 100%'
  return `${Math.round(ratio * 100)}%`
}

async function takeScreenshot(args = {}) {
  const maxInlineBytes = Number.isFinite(Number(args.maxInlineBytes)) ? Number(args.maxInlineBytes) : 1048576
  const hasRatio = args.ratio !== undefined && args.ratio !== null
  const hasLine = args.line !== undefined && args.line !== null

  if (hasRatio || hasLine) {
    const spec = hasLine ? { line: Number(args.line) } : { ratio: Number(args.ratio) }
    if (hasLine && (!Number.isFinite(spec.line) || spec.line <= 0)) {
      throw new Error('line must be a positive integer')
    }
    if (!hasLine && (!Number.isFinite(spec.ratio) || spec.ratio < 0 || spec.ratio > 1)) {
      throw new Error('ratio must be between 0 and 1')
    }
    await setScroll(spec).catch((error) => log('setScroll failed:', error.message))
    return engineTool('screenshot', { maxInlineBytes })
  }

  // 默认返回 4 张：顶部 / 1/3 / 2/3 / 底部
  const ratios = [0, 1 / 3, 2 / 3, 1]
  const content = []
  for (const ratio of ratios) {
    await setScroll({ ratio }).catch((error) => log('setScroll failed:', error.message))
    const result = await engineTool('screenshot', { maxInlineBytes })
    content.push({ type: 'text', text: `--- screenshot ${labelOf(ratio)} ---` })
    if (Array.isArray(result?.content)) content.push(...result.content)
    else content.push({ type: 'text', text: JSON.stringify(result) })
  }
  return { content }
}

const CORE_TOOLS = [
  {
    name: 'create_web_fuzzer_tabs',
    description:
      'Create one or more NEW Web Fuzzer tabs from raw HTTP requests. Creation does not send traffic. Returns tabIds; pass a tabId to execute_web_fuzzer_tab.',
    inputSchema: {
      type: 'object',
      properties: {
        tabs: {
          type: 'array',
          minItems: 1,
          items: {
            type: 'object',
            properties: {
              request: { type: 'string', description: 'Complete raw HTTP request with CRLF separators' },
              isHttps: { type: 'boolean' },
              tabName: { type: 'string' },
            },
            required: ['request', 'isHttps'],
          },
        },
        targetGroupId: { type: 'string' },
        openFlag: { type: 'boolean', default: true },
      },
      required: ['tabs'],
    },
  },
  {
    name: 'execute_web_fuzzer_tab',
    description:
      'Execute one existing tab through the visible Yakit UI and wait for completion. Returns JSON with taskId, tabId, ok and response counts.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string' },
        timeoutSeconds: { type: 'number', minimum: 1, maximum: 300, default: 60 },
        minDelaySeconds: { type: 'number', minimum: 0 },
        maxDelaySeconds: { type: 'number', minimum: 0 },
      },
      required: ['tabId'],
    },
  },
  {
    name: 'screenshot',
    description:
      'Capture the visible Yakit page as PNG. With line or ratio, scroll to that position first. Without parameters, returns 4 images covering top / 1/3 / 2/3 / bottom.',
    inputSchema: {
      type: 'object',
      properties: {
        line: { type: 'integer', minimum: 1, description: 'Scroll the response editor to this line' },
        ratio: { type: 'number', minimum: 0, maximum: 1, description: 'Scroll request/response to this ratio' },
        maxInlineBytes: { type: 'integer', minimum: 0, maximum: 1048576, default: 1048576 },
      },
    },
  },
  {
    name: 'query_web_fuzzer_execution_result',
    description:
      'Read persisted response metadata for a completed task without rerunning it. Requires the taskId returned by execute_web_fuzzer_tab.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'number', minimum: 1 },
        limit: { type: 'number', minimum: 1, maximum: 100, default: 10 },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'close_web_fuzzer_tabs',
    description: 'Close existing Web Fuzzer tabs and delete their saved configurations. Use final tabIds from create/list.',
    inputSchema: {
      type: 'object',
      properties: {
        tabIds: { type: 'array', minItems: 1, items: { type: 'string' } },
      },
      required: ['tabIds'],
    },
  },
]

const FORWARD_TOOLS = new Set([
  'create_web_fuzzer_tabs',
  'execute_web_fuzzer_tab',
  'query_web_fuzzer_execution_result',
  'close_web_fuzzer_tabs',
])

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`)
}

function respond(id, payload) {
  send({ jsonrpc: '2.0', id, ...payload })
}

async function handle(method, params) {
  switch (method) {
    case 'initialize':
      return {
        protocolVersion: params?.protocolVersion || '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'mini-yakit', version: '1.0.0' },
      }
    case 'ping':
      return {}
    case 'tools/list':
      return { tools: CORE_TOOLS }
    case 'resources/list':
      return { resources: [] }
    case 'prompts/list':
      return { prompts: [] }
    case 'tools/call': {
      const name = params?.name
      const args = params?.arguments || {}
      if (name === 'screenshot') return takeScreenshot(args)
      if (!FORWARD_TOOLS.has(name)) throw new Error(`Tool not available: ${name}`)
      return engineTool(name, args)
    }
    default:
      throw new Error(`Unsupported method: ${method}`)
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })
rl.on('line', (line) => {
  if (!line.trim()) return
  let message
  try {
    message = JSON.parse(line)
  } catch (error) {
    log('invalid JSON input:', error.message)
    return
  }
  // notification：没有 id，不需要回复
  if (message.id === undefined) return
  handle(message.method, message.params)
    .then((result) => respond(message.id, { result }))
    .catch((error) => respond(message.id, { error: { code: -32603, message: error.message || String(error) } }))
})
