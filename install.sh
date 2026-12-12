#!/usr/bin/env bash
# mini-yakit 一键安装：检查 Docker 环境 -> 拉取预构建镜像 -> 启动容器
# 用法：bash install.sh
set -euo pipefail

IMAGE="crpi-d5ts35sahu1srny4.cn-heyuan.personal.cr.aliyuncs.com/mini-yakit/mini-yakit@sha256:8d3936b5d2152a758f7143ddee0c39ace7a841d5953f17aefad573f0a6e1fa5f"

info() { printf '\033[1;34m[mini-yakit]\033[0m %s\n' "$*"; }
err()  { printf '\033[1;31m[error]\033[0m %s\n' "$*" >&2; }

cd "$(dirname "$0")"

# 1. 检查 docker
if ! command -v docker >/dev/null 2>&1; then
  err "未找到 docker，请先安装 Docker：https://docs.docker.com/get-docker/"
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  err "Docker 守护进程未运行，请先启动 Docker Desktop / dockerd"
  exit 1
fi

# 2. 检查 docker compose v2
if ! docker compose version >/dev/null 2>&1; then
  err "未找到 docker compose v2（需要 'docker compose' 命令）"
  err "请升级 Docker Desktop 或安装 compose 插件：https://docs.docker.com/compose/install/"
  exit 1
fi

info "环境检查通过：$(docker --version)"
info "$(docker compose version | head -n 1)"

# 3. 拉取预构建镜像（固定 digest，公开仓库无需登录）
info "拉取镜像 ..."
if ! docker pull "$IMAGE"; then
  err "镜像拉取失败：请检查网络能否访问阿里云容器镜像服务"
  exit 1
fi

# 4. 启动容器
info "启动容器 ..."
if ! docker compose up -d; then
  err "容器启动失败：请确认 11432 端口未被占用"
  exit 1
fi

# 5. 输出状态
docker compose ps
info "完成。MCP 已监听 127.0.0.1:11432"
