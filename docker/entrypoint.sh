#!/bin/sh
set -eu

DISPLAY_NUM="${DISPLAY_NUM:-99}"
SCREEN_SIZE="${SCREEN_SIZE:-1920x1080x24}"
APP_DIR="${APP_DIR:-/opt/mini-yakit}"
ENGINE_DIR="${ENGINE_DIR:-/root/yakit-projects/yak-engine}"

# 镜像里引擎是压缩存储的，首次启动解压到可执行文件（优先 xz）。
if [ ! -x "${ENGINE_DIR}/yak" ] && [ -f "${ENGINE_DIR}/yak.xz" ]; then
  echo "[mini-yakit] decompressing yak engine (xz)..."
  xz -dc "${ENGINE_DIR}/yak.xz" > "${ENGINE_DIR}/yak"
  chmod +x "${ENGINE_DIR}/yak"
elif [ ! -x "${ENGINE_DIR}/yak" ] && [ -f "${ENGINE_DIR}/yak.gz" ]; then
  echo "[mini-yakit] decompressing yak engine (gzip)..."
  gunzip -c "${ENGINE_DIR}/yak.gz" > "${ENGINE_DIR}/yak"
  chmod +x "${ENGINE_DIR}/yak"
fi

# 启动虚拟显示；截图（webContents.capturePage）需要窗口被真实渲染。
Xvfb ":${DISPLAY_NUM}" -screen 0 "${SCREEN_SIZE}" -nolisten tcp >/tmp/xvfb.log 2>&1 &
XVFB_PID=$!

export DISPLAY=":${DISPLAY_NUM}"

cleanup() {
  kill "${APP_PID:-}" "${XVFB_PID}" 2>/dev/null || true
}
trap cleanup INT TERM EXIT

# 等 X socket 就绪
i=0
while [ ! -S "/tmp/.X11-unix/X${DISPLAY_NUM}" ] && [ "${i}" -lt 100 ]; do
  i=$((i + 1))
  sleep 0.1
done

# electron-builder 的 linux-unpacked 可执行文件通常叫 yakit，兜底自动探测。
if [ -x "${APP_DIR}/yakit" ]; then
  APP_BIN="${APP_DIR}/yakit"
else
  APP_BIN="$(find "${APP_DIR}" -maxdepth 1 -type f -perm -u+x | head -n 1)"
fi
if [ -z "${APP_BIN}" ]; then
  echo "mini-yakit executable not found in ${APP_DIR}" >&2
  exit 1
fi

echo "[mini-yakit] display=${DISPLAY} screen=${SCREEN_SIZE} mcp=${YAKIT_MCP_HOST:-127.0.0.1}:${YAKIT_MCP_PORT:-11432}"
echo "[mini-yakit] app=${APP_BIN}"

# 容器内以 root 运行，必须关闭 Chromium sandbox；软件渲染适配无 GPU 环境。
"${APP_BIN}" \
  --no-sandbox \
  --disable-gpu \
  --disable-dev-shm-usage \
  "$@" &
APP_PID=$!

wait "${APP_PID}"
