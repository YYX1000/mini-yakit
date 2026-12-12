/**
 * MCP 截图滚动桥。
 *
 * 主进程通过 webContents.executeJavaScript 调用 window.__YAKIT_MCP_SCROLL_EDITORS__，
 * 把当前可见的请求/响应 Monaco 编辑器滚动到指定比例，用于连续截图覆盖长请求、长响应。
 * 这里只在调用时动态加载 monaco，避免把 Monaco 拉进首屏 bundle。
 */
type MonacoModule = typeof import('monaco-editor/esm/vs/editor/editor.api')

let monacoPromise: Promise<MonacoModule> | undefined

const loadMonaco = () => {
  if (!monacoPromise) monacoPromise = import('monaco-editor/esm/vs/editor/editor.api')
  return monacoPromise
}

type ScrollSpec = number | { ratio?: number; line?: number }

const normalizeRatio = (value: unknown, fallback = 0) => {
  const number = Number(value)
  return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : fallback
}

const scrollVisibleEditors = async (spec: ScrollSpec): Promise<number> => {
  let ratio = 0
  let line = 0
  if (typeof spec === 'number') {
    ratio = normalizeRatio(spec)
  } else if (spec && typeof spec === 'object') {
    if (spec.line !== undefined) {
      const value = Number(spec.line)
      if (Number.isFinite(value) && value > 0) line = Math.floor(value)
    }
    if (!line) ratio = normalizeRatio(spec.ratio)
  }

  const monaco = await loadMonaco()
  const visible = monaco.editor
    .getEditors()
    .map((editor) => ({ editor, node: editor.getDomNode() }))
    .filter(({ node }) => {
      if (!node) return false
      const rect = node.getBoundingClientRect()
      return rect.width > 200 && rect.height > 100 && rect.bottom > 0 && rect.top < window.innerHeight
    })
    .map(({ editor, node }) => ({ editor, rect: (node as HTMLElement).getBoundingClientRect() }))
    .sort((a, b) => a.rect.x - b.rect.x)

  if (visible.length === 0) return 0
  // 最左边是请求编辑器，最右边是响应编辑器；多于两个时取两端，避免误滚侧边栏/弹窗里的编辑器。
  const targets = visible.length >= 2 ? [visible[0], visible[visible.length - 1]] : visible

  if (line > 0) {
    // 指定行号：响应编辑器定位到该行，请求编辑器回到顶部
    const responseEditor = targets[targets.length - 1].editor
    const requestEditor = targets[0].editor
    if (requestEditor !== responseEditor) requestEditor.setScrollTop(0)
    responseEditor.revealLineInCenter(line)
    return 1
  }

  // 比例模式：请求/响应编辑器同时滚动
  let scrolled = 0
  for (const { editor } of targets) {
    const max = editor.getScrollHeight() - editor.getLayoutInfo().height
    if (max > 0) {
      editor.setScrollTop(Math.round(max * ratio))
      scrolled++
    }
  }
  return scrolled
}

declare global {
  interface Window {
    __YAKIT_MCP_SCROLL_EDITORS__?: (spec: ScrollSpec) => Promise<number>
  }
}

window.__YAKIT_MCP_SCROLL_EDITORS__ = scrollVisibleEditors

export {}
