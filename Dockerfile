# syntax=docker/dockerfile:1
#
# mini-yakit Docker 版：
#   - 应用在容器内以 Xvfb 虚拟显示运行（无桌面依赖）
#   - 只暴露 MCP 端口 11432（Streamable HTTP）
#   - AI 通过 MCP 的 create/execute/screenshot 完成“传请求包 → GUI 发包 → 返回截图”
#
# 构建：docker build -t mini-yakit .
# 运行：docker run --rm -p 127.0.0.1:11432:11432 --shm-size=1g mini-yakit

# ---------------------------------------------------------------------------
# 构建阶段：安装依赖 → 构建渲染端/主进程 → 打 Linux 便携目录
# ---------------------------------------------------------------------------
FROM node:22-bookworm AS builder
# 国内网络访问 GitHub Releases 不稳定，Electron / electron-builder 工具集走 npmmirror
ENV DEBIAN_FRONTEND=noninteractive \
    HUSKY=0 \
    YARN_NETWORK_TIMEOUT=600000 \
    ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ \
    ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/
WORKDIR /app

# 原生依赖编译工具（node-gyp / electron 依赖可能用到）
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ git ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# 仓库使用 Yarn 1
RUN corepack enable && corepack prepare yarn@1.22.22 --activate \
 && yarn config set network-timeout 600000 --global

# 可选 npm 镜像：国内建议 --build-arg NPM_REGISTRY=https://registry.npmmirror.com
# Yarn 1 会直接使用 lockfile 里的 resolved URL，所以需要先重写 lockfile。
ARG NPM_REGISTRY=""

# 先复制依赖清单，最大化利用 Docker 层缓存
COPY package.json yarn.lock .npmrc ./
COPY cli ./cli
COPY app/renderer/src/main/package.json app/renderer/src/main/yarn.lock app/renderer/src/main/.npmrc ./app/renderer/src/main/
RUN if [ -n "${NPM_REGISTRY}" ]; then \
      REGISTRY="${NPM_REGISTRY%/}"; \
      sed -i "s#https://registry.yarnpkg.com#${REGISTRY}#g; s#https://registry.npmjs.org#${REGISTRY}#g" \
        yarn.lock app/renderer/src/main/yarn.lock; \
      # npmmirror 没有 @yakit-libs/yakit-ui-icons@0.3.7（CDN 404），这个包回退官方源
      sed -i "s#${REGISTRY}/@yakit-libs/yakit-ui-icons/#https://registry.npmjs.org/@yakit-libs/yakit-ui-icons/#g" \
        yarn.lock app/renderer/src/main/yarn.lock; \
      yarn config set registry "${REGISTRY}" --global; \
    fi
# BuildKit 缓存挂载：首次构建仍会下载，后续同名依赖直接命中缓存。
RUN --mount=type=cache,target=/root/.cache/yarn,sharing=locked \
    yarn cli install

# Electron 44 的 npm 包不再通过 postinstall 下载二进制，需要显式触发；
# 会走上面的 ELECTRON_MIRROR，产物在 node_modules/electron/dist。
RUN node node_modules/electron/install.js

# 复制源码并做生产构建（渲染端 + 主进程）
COPY . .
RUN yarn cli build -v yakit

# 删除 mini-yakit 不再使用的引导动画/新手引导资源
RUN find app/renderer/pages/main/assets -type f \
      \( -name 'menu-guide-step-*' -o -name 'knowledge-joyride-*' \) -delete

# 只生成 linux-unpacked（不生成 AppImage / 不下载 icons 工具集）
RUN YAKIT_EDITION=yakit YAKIT_BUILTIN_ENGINE=off \
    ./node_modules/.bin/electron-builder --linux dir --x64 \
      --config ./docker/electron-builder.linux.js

# 精简打包产物：删除 Electron 未用文件，压缩体积较大的 chromium 许可证文本
RUN cd release/linux-unpacked \
 && rm -f resources/default_app.asar libvk_swiftshader.so libvulkan.so.1 vk_swiftshader_icd.json chrome_200_percent.pak \
 && gzip -9 LICENSES.chromium.html

# ---------------------------------------------------------------------------
# 运行阶段：Xvfb + Electron + 本地 yak 引擎
# ---------------------------------------------------------------------------
FROM debian:bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive \
    DISPLAY=:99 \
    YAKIT_MCP_HOST=0.0.0.0 \
    YAKIT_MCP_PORT=11432 \
    YAKIT_AUTO_ENTER_PROJECT=1 \
    ELECTRON_DISABLE_SECURITY_WARNINGS=true

# Electron / Xvfb 运行时依赖，以及中文字体（保证截图里 UI 文字正常）
# 体积优化：用 WQY 微米黑（~5MB）替代 Noto CJK（~89MB），并清理 Xvfb 用不到的 Mesa/LLVM/图标主题
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      xvfb curl ca-certificates xz-utils \
      libgtk-3-0 libnss3 libasound2 libgbm1 libxss1 libxtst6 \
      libx11-xcb1 libxcb1 libxcb-shm0 libxcb-keysyms1 libxcb-dri3-0 \
      libxfixes3 libxi6 libxrender1 libxext6 libxkbcommon0 libxkbcommon-x11-0 libxshmfence1 \
      libdrm2 libxcomposite1 libxdamage1 libxrandr2 libx11-6 \
      libatk1.0-0 libatk-bridge2.0-0 libcups2 libpango-1.0-0 \
      libcairo2 libatspi2.0-0 libsecret-1-0 libnotify4 libglib2.0-0 \
      fonts-wqy-microhei fontconfig \
 && rm -rf /usr/share/icons/Adwaita /usr/share/icons/default \
           /usr/share/fonts/opentype/noto /usr/share/fonts/truetype/dejavu \
           /usr/lib/x86_64-linux-gnu/dri /usr/lib/x86_64-linux-gnu/gconv \
           /usr/share/mime /usr/share/doc /usr/share/man /usr/share/info \
 && fc-cache -f \
 && (dpkg --force-depends --purge libllvm15 libz3-4 libgl1-mesa-dri libicu72 libxml2 adwaita-icon-theme >/dev/null 2>&1 || true) \
 && rm -rf /var/lib/apt/lists/*

# electron-builder 产出的便携版 Yakit
COPY --from=builder /app/release/linux-unpacked /opt/mini-yakit

# Linux x64 本地引擎。应用固定从 $YAKIT_HOME/yak-engine/yak 查找。
# 镜像里存 xz（~56MB），entrypoint 启动时解压到 yak（~209MB），显著减小镜像层。
ARG YAK_ENGINE_VERSION=latest
RUN mkdir -p /root/yakit-projects/yak-engine /root/.yakit/yakit \
 && curl -fL --retry 5 --retry-delay 2 \
      -o /tmp/yak \
      "https://yaklang.oss-cn-beijing.aliyuncs.com/yak/${YAK_ENGINE_VERSION}/yak_linux_amd64" \
 && chmod +x /tmp/yak \
 && xz -9 -c /tmp/yak > /root/yakit-projects/yak-engine/yak.xz \
 && rm -f /tmp/yak

# 无头启动配置：跳过工作空间确认，使用本地引擎
COPY docker/config.json /root/.yakit/yakit/config.json
COPY docker/yakit-local.json /root/yakit-projects/base/yakit-local.json

COPY docker/entrypoint.sh /usr/local/bin/mini-yakit-entrypoint
RUN chmod +x /usr/local/bin/mini-yakit-entrypoint

# 唯一对外端口：MCP（Streamable HTTP）
EXPOSE 11432

ENTRYPOINT ["/usr/local/bin/mini-yakit-entrypoint"]
