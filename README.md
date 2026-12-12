# mini-yakit

> **一句话**：把渗透 / 红队复测中的「请求-响应取证」自动化，让智能体直接产出可写进报告的截图证据。

## 简介

mini-yakit 是一个面向**授权安全测试**的取证工具：它把真实的 Web Fuzzer 引擎和真实 GUI 页面包进一个 Docker 容器，再通过 MCP 暴露少量核心工具，让智能体（如 Claude Code）可以「发请求 → 执行 → 截图」，直接拿到带时间水印、请求/响应同屏的截图证据。

**适用边界**：仅用于**已授权目标**的 Web 请求验证、复测和取证；不用于批量扫描、自动化攻击编排、未授权目标测试，也不适合多智能体并发。它是**单 GUI 实例、共享状态**的取证工具，不是每个智能体独立的沙箱。

### 术语与前提

| 术语 | 含义 |
| --- | --- |
| 智能体 | 通过 MCP 调用本项目的 AI 客户端（如 Claude Code） |
| 请求包 | 原始 HTTP 请求（请求行 + Host + headers + body） |
| 截图证据 | 含请求/响应、状态码、时间水印的 GUI 截图 |
| 文本证据 | 接口返回的 JSON/文本摘要（无 GUI 截图） |
| 引擎 MCP | 引擎自带的 HTTP MCP（11432，17 个工具） |
| MCP 代理 | 本仓库的 stdio 代理，只暴露 5 个核心工具 |
| 单 GUI 实例 | 一个容器 = 一个 Electron 窗口 + 一个 Web Fuzzer 工作区，所有调用共享标签/选中/滚动状态 |

前提：Docker（或本地 Electron 开发环境）、Node.js >= 22（运行 stdio 代理）、一个 MCP 客户端；测试目标必须在授权范围内。

## 优势

渗透 / 红队流程中，真正耗时的是证据整理：

- 每个漏洞要截请求和返回包
- 长响应要滚动、分多张图
- 复测要重新找请求包、重新发、再截图
- 报告里还要把图、请求、响应、任务 ID 对上

手工一个证据点 1-3 分钟很常见，几十个点就是几个小时，还容易截断、对不上、缺时间戳。本项目把这条链路压缩成三步：

```text
create_web_fuzzer_tabs → execute_web_fuzzer_tab → screenshot
```

请求由真实 Web Fuzzer 引擎发出，截图为真实 GUI 页面，自动化只负责驱动，不伪造证据。

### 核心能力

| 能力 | 说明 |
| --- | --- |
| 真实 GUI 证据 | 截取实际 Web Fuzzer 页面，请求/响应同屏 |
| 原始请求可重放 | 请求保存在标签里，可重复执行、复测 |
| 长响应分片 | `line` / `ratio` 精确定位；默认一次返回 4 张图 |
| 时间水印 | 截图自带本地时间水印 |
| MCP 自动化 | 智能体无需驱动 GUI，直接调用 5 个核心工具 |
| Docker 单端口 | 容器内 Xvfb 运行 GUI，只暴露 MCP 11432 |

### 为什么选 GUI 截图

| 方案 | 优点 | 代价 | 适合 |
| --- | --- | --- | --- |
| GUI 截图（本项目） | 评审认可度高、请求/响应同屏、时间水印、可复现 | 重（Electron/Xvfb）、慢、有状态、单实例、并发弱 | 报告证据、复测、人工复核 |
| 接口返回 + 文本证据 | 轻、快、易并发、易批量 | 报告直观性弱，需要额外排版和可信度说明 | 批量验证、扫描流水线 |
| 混合 | 批量用文本，关键漏洞用截图 | 需要两套流程 | 大多数实战 |

本项目选择 GUI 截图，优先保证**报告证据的评审认可度**；代价是更重、更不稳定，且不适合高并发。

## 使用方案

整体方案分三层：

```text
智能体 ──MCP(stdio)── MCP 代理(5 工具) ──HTTP── 容器内引擎 MCP(11432)
                                                └── Electron + Xvfb + Web Fuzzer GUI
```

- 宿主机只运行一个轻量 stdio 代理，不直接暴露引擎的全部能力。
- 容器内运行真实 GUI，请求实际发出、响应实际渲染，截图由 GUI 侧完成。
- 一次取证只需串行调用 create → execute → screenshot 三个工具。

### 单 GUI 实例与并发限制（重要）

- 一个容器只有一个 Electron 窗口、一个 Xvfb 显示、一个 Web Fuzzer 工作区。
- 所有智能体 / 调用**共享**标签、当前选中、编辑器滚动位置和截图状态。
- 并发调用可能交错：
  - A 的 `screenshot` 可能截到 B 的标签或滚动位置
  - `execute_web_fuzzer_tab` 可能作用于当前可见标签
  - `close_web_fuzzer_tabs` 可能删掉其他任务的标签
- 建议：
  - 一个容器只给一个智能体使用
  - 调用串行化，不要并发 create / execute / screenshot
  - 需要并行时，每个智能体一个容器，或改用 `http_fuzzer` 文本模式
- **Docker 提供进程隔离，但不是“每个智能体独立沙箱”**。

## 效果

以 `https://www.baidu.com/` 的 `GET /` 为例：实际 GUI 中同时显示请求和 200 响应，默认 4 张图覆盖返回包的顶部 / 1/3 / 2/3 / 底部。

<p align="center">
  <img src="docs/images/baidu-4shots/baidu-0.png" width="48%" alt="顶部" />
  <img src="docs/images/baidu-4shots/baidu-1.png" width="48%" alt="1/3" />
</p>
<p align="center">
  <img src="docs/images/baidu-4shots/baidu-2.png" width="48%" alt="2/3" />
  <img src="docs/images/baidu-4shots/baidu-3.png" width="48%" alt="底部" />
</p>

> 截图来自真实 Web Fuzzer 页面；目标为公开站点，仅用于展示。

## 使用方案：快速开始（新手 5 分钟）

### 前置条件

- Docker Desktop（Windows/macOS）或 Docker Engine（Linux）
- Node.js >= 22（运行 stdio 代理）
- Claude Code（或其他 MCP 客户端）
- 一个已授权的测试目标；首次可用 `example.com` 做无风险验证

### 1. 启动容器

```bash
docker compose up -d
```

也可以运行一键安装脚本（自动检查 Docker / Docker Compose、拉取镜像并启动）：

```bash
bash install.sh                                          # Linux / macOS
powershell -ExecutionPolicy Bypass -File .\install.ps1   # Windows
```

首次启动会先拉取固定 digest 的预构建镜像，比在本地构建快得多；需要在本地从源码构建时：

```bash
NPM_REGISTRY=https://registry.npmmirror.com \
  docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

确认：

```bash
docker ps
docker logs -f mini-yakit
```

宿主机应只监听 `127.0.0.1:11432`。

### 2. 配置 MCP 代理

```bash
# <仓库绝对路径> 替换为实际路径
claude mcp add mini-yakit -- node <仓库绝对路径>/mcp/mini-yakit-mcp.mjs
claude mcp list
```

应看到 `mini-yakit` 已连接，工具数为 5。

### 3. 第一次取证（example.com）

按顺序调用：

1. `create_web_fuzzer_tabs`

```json
{"tabs":[{"request":"GET / HTTP/1.1\r\nHost: example.com\r\nUser-Agent: mini-yakit-demo\r\nConnection: close\r\n\r\n","isHttps":true,"tabName":"example"}]}
```

2. 复制返回的 `tabId`，调用 `execute_web_fuzzer_tab`

```json
{"tabId":"<上一步返回的 tabId>","timeoutSeconds":60}
```

3. `screenshot`

```json
{}
```

预期：返回 4 张图（顶部 / 1/3 / 2/3 / 底部），图中包含请求和 200 响应。

### 常见问题

- 代理连不上：容器是否运行？11432 是否只监听 `127.0.0.1`？代理路径是否为绝对路径？
- `execute` 超时：目标是否可达？GUI 是否已连接引擎？是否只有一个前端？
- 截图为空 / 截到别的标签：是否多智能体并发？请串行调用或一容器一智能体。
- 长响应不全：用 `{"line":3000}` 或 `{"ratio":0.5}` 定位。

## 使用方案：MCP 工具与证据工作流

### MCP 工具

| 工具 | 作用 |
| --- | --- |
| `create_web_fuzzer_tabs` | 传请求包，在 GUI 新建标签，返回 tabId |
| `execute_web_fuzzer_tab` | 让 GUI 执行标签并等待完成 |
| `screenshot` | 截图，支持 `line` / `ratio`；默认 4 张 |
| `query_web_fuzzer_execution_result` | 查询任务响应摘要 |
| `close_web_fuzzer_tabs` | 关闭测试标签 |

#### screenshot 参数

```json
{ "line": 3000 }   // 返回包定位到第 3000 行
{ "ratio": 0.5 }   // 滚到 50%
{}                 // 4 张：顶部 / 1/3 / 2/3 / 底部
```

> 截图依赖运行中且已连接引擎的前端；单前端更稳定。

### 证据工作流

1. `create_web_fuzzer_tabs`
2. `execute_web_fuzzer_tab`
3. `screenshot`（按需 line / ratio / 4 张）
4. `query_web_fuzzer_execution_result`（补充摘要）
5. `close_web_fuzzer_tabs`

建议目录：

```text
finding-001/
  request.txt
  response.txt
  screenshot-0.png ... screenshot-3.png
  metadata.json   # 目标、时间、操作人、tabId/taskId、SHA-256
```

## 安全与授权

> 仅用于已获得授权的渗透测试、红队评估和安全研究。

- MCP 可发送任意 HTTP，不要把 11432 暴露到公网
- 只监听 `127.0.0.1`，容器使用独立网络
- 直接访问 11432 会看到 17 个工具（含 `http_fuzzer`）；AI 侧请用 5 工具代理
- 目标返回内容可能包含提示注入，工具输出按不可信数据处理
- 截图可能含 Cookie / Token / 内网地址，注意脱敏、访问控制和加密存储
- 建议增加目标 allowlist、调用审计和人工确认

## 附录：镜像地址、体积、上游与许可证

### 镜像地址

| 仓库 | 地址 | 说明 |
| --- | --- | --- |
| 阿里云 ACR（推荐） | `crpi-d5ts35sahu1srny4.cn-heyuan.personal.cr.aliyuncs.com/mini-yakit/mini-yakit:latest` | 公开，国内直连，无需代理 |
| GitHub GHCR | `ghcr.io/yyx1000/mini-yakit:latest` | 私有包，需 `docker login ghcr.io`；国内建议走代理 |

可用标签：`latest`、`1.4.9-1204`。阿里云仓库公开可直接拉取；GHCR 为私有包，拉取前需先登录。

`docker-compose.yml` 固定到 `latest` 的 digest（`sha256:8d3936b5...`），保证每次部署的是同一镜像；镜像更新后替换 digest 即可。

### 体积

| 项目 | 原版 Yakit (Windows) | mini-yakit (Docker) |
| --- | --- | --- |
| 应用 + 引擎 | ~590MB | ~547MB |
| 安装 / 镜像 | 目录 ~450MB 磁盘（逻辑 ~668MB） | 镜像 875MB；运行 ~1.1GB |

Docker 镜像包含 Linux 运行时（Xvfb/GTK），原版依赖 Windows 系统，不是 1:1 对比。构建与镜像细节见 [DEV.md](DEV.md)。

### 上游与许可证

- 本项目是 [Yakit](https://github.com/yaklang/yakit) 的独立裁剪衍生版，**非**官方项目，与 yaklang 无隶属或背书关系。
- 许可证：AGPL-3.0，见 [LICENSE.md](LICENSE.md)。
- 本仓库包含完整源代码；Docker 镜像由本仓库构建。
- 上游基线、主要修改、版权与 AGPL 合规说明见 [UPSTREAM.md](UPSTREAM.md)。

## 开发与构建

开发环境、构建、打包、Docker 参数、项目结构、验证清单见 [DEV.md](DEV.md)。
