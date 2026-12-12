# mini-yakit 开发文档

README 只保留产品定位与使用说明；开发、构建、打包、项目结构与验证流程统一放在这里。

## 环境要求

- Node.js >= 22.22.0
- Yarn（仓库使用 Yarn 1 / `yarn.lock`）
- Docker（构建镜像时）
- Windows / macOS 桌面环境（本地 Electron 开发）

## 依赖安装

启动前先检查依赖是否与仓库一致：

```bash
yarn check-deps
```

安装依赖（根目录 Electron + Main-Render）：

```bash
yarn cli install
```

## 启动开发环境

```bash
# 启动两个 Vite 服务：主界面 :3000 / Link :5173
yarn cli start -v yakit

# 两个渲染端真正就绪后再启动 Electron
yarn cli electron
```

> 端口 LISTEN 不等于页面编译完成；启动 Electron 前需确认 `3000`、`5173` 都能返回有效 HTML。

## 构建与打包

```bash
# 生产构建（渲染端 + 主进程）
yarn cli build -v yakit

# Windows 安装包
yarn cli pack -s win -v yakit
```

- 构建产物：`dist/electron/`、`app/renderer/pages/`
- 这些目录均可在下次构建时重新生成

## Docker 构建

Dockerfile 为多阶段构建：

1. **builder（node:22-bookworm）**
   - `yarn cli install`
   - Electron 44 已不再通过 postinstall 自动下载二进制，显式执行 `node node_modules/electron/install.js`
   - `yarn cli build -v yakit`
   - 删除 mini-yakit 不再使用的引导动画资源
   - `electron-builder --linux dir --x64`，使用 `docker/electron-builder.linux.js`
     - `linux.target = dir`，不生成 AppImage
     - `electronDist = node_modules/electron/dist`，不访问 GitHub Releases
     - Linux icon 使用 `app/assets/yakitlogo.png`，避免下载 icons 工具集
2. **runtime（debian:bookworm-slim）**
   - Xvfb + Electron 运行库
   - WQY 微米黑替代 Noto CJK
   - 裁剪 LLVM/Z3/Mesa DRI/Adwaita/ICU/gconv/mime/docs/DejaVu 等非必需系统文件
   - Linux yak 引擎以 xz 存储（`YAK_ENGINE_VERSION` 可固定版本），entrypoint 启动时解压
   - 预置 `autoStart` / `no-autoboot-latest-version-check` / `YAKIT_AUTO_ENTER_PROJECT`，启动直接进入 Web Fuzzer

构建参数：

```bash
docker build \
  --build-arg NPM_REGISTRY=https://registry.npmmirror.com \
  --build-arg YAK_ENGINE_VERSION=latest \
  -t mini-yakit .
```

- `NPM_REGISTRY`：会重写两份 lockfile 的下载地址；npmmirror 缺少的 `@yakit-libs/yakit-ui-icons` 会自动回退官方源
- `YAK_ENGINE_VERSION`：Linux 引擎版本，默认 `latest`
- `/root/.cache/yarn` 使用 BuildKit cache mount，依赖清单不变时不会重复下载
- 当前镜像约 **875MB**，运行中可写层约 **253MB**（解压后的 yak 引擎约 209MB）

### 推送镜像

阿里云 ACR **不接受** BuildKit 默认附带的 attestation 清单（报错
`unknown manifest class for application/vnd.oci.empty.v1+json`），推送前需用
buildx 生成不带 provenance/sbom 的单平台 manifest（层会复用，不会重传）：

```bash
REG=crpi-d5ts35sahu1srny4.cn-heyuan.personal.cr.aliyuncs.com/mini-yakit/mini-yakit

# 先本地构建（compose 会把镜像打成 $REG:latest）
docker compose -f docker-compose.yml -f docker-compose.build.yml build

printf "FROM $REG:latest\n" | docker buildx build \
  --provenance=false --sbom=false --platform linux/amd64 \
  --push -t "$REG:latest" -

# 同一 manifest 打版本标签
docker buildx imagetools create -t "$REG:1.4.9-1204" "$REG:latest"
```

GHCR 可以直接 `docker push`（默认 OCI index 可被接受）。

## 项目结构

| 模块 | 路径 | 作用 | 端口 |
| --- | --- | --- | --- |
| Electron 主进程 | `app/main/` | 窗口、IPC、gRPC、截图 | - |
| 主渲染端 | `app/renderer/src/main/` | Web Fuzzer 唯一页面 | `3000` |
| Link 渲染端 | `app/renderer/src/main/src/engineLinkStartup/` | 引擎连接启动页 | `5173` |

MCP 相关实现：

| 文件 | 作用 |
| --- | --- |
| `mcp/mini-yakit-mcp.mjs` | 宿主机 stdio MCP 代理，只暴露 5 个核心工具 |
| `app/main/screenshotScrollServer.js` | 容器内滚动控制端点 `127.0.0.1:11433` |
| `app/main/yakitScreenshot.js` | 截图、滚动比例、行号定位 |
| `app/renderer/src/main/src/utils/mcpScreenshotScroll.ts` | 按比例/行号滚动 Monaco 请求/响应编辑器 |
| `app/main/handlers/httpFuzzer.js` | 新一轮执行时重置截图滚动位置 |

## 验证清单

每次改动后至少执行：

```bash
# 渲染端类型检查
fnm exec --using=22.23.5 -- sh -c "cd app/renderer/src/main && node node_modules/typescript/bin/tsc -p tsconfig.checker.json --noEmit"

# 主进程构建
node scripts/build-electron.mjs --mode development
```

启动后确认：

- Web Fuzzer 自动打开
- 无 `No handler registered`
- 无动态 import 404
- MCP `tools/list` 只返回 5 个工具
- `create → execute → screenshot` 正常
- `screenshot({line})` / `screenshot({ratio})` 定位正确
- 默认 `screenshot({})` 返回 4 张图

## 开发规则

- UI 裁剪规则、启动链路、已知遗留项以 [`AGENTS.md`](AGENTS.md) 为准
- 不要删除 Web Fuzzer 的 UI 图片/图标
- 不要按“看起来无关”批量删除 `app/main/handlers/**`；删除 handler 必须同步 `app/main/ipc.js` 注册并实际启动验证

## 许可证

沿用 Yakit 的 AGPL-3.0，见 `LICENSE.md`。
