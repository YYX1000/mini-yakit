# mini-yakit 一键安装（Windows PowerShell）：检查 Docker 环境 -> 拉取预构建镜像 -> 启动容器
# 用法：powershell -ExecutionPolicy Bypass -File .\install.ps1
$ErrorActionPreference = 'Stop'

$Image = 'crpi-d5ts35sahu1srny4.cn-heyuan.personal.cr.aliyuncs.com/mini-yakit/mini-yakit@sha256:8d3936b5d2152a758f7143ddee0c39ace7a841d5953f17aefad573f0a6e1fa5f'

function Write-Info($Message) { Write-Host "[mini-yakit] $Message" -ForegroundColor Cyan }
function Write-Err($Message)  { Write-Host "[error] $Message" -ForegroundColor Red }

Set-Location $PSScriptRoot

# 1. 检查 docker
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Err '未找到 docker，请先安装 Docker Desktop：https://www.docker.com/products/docker-desktop/'
    exit 1
}

docker info *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Err 'Docker 守护进程未运行，请先启动 Docker Desktop'
    exit 1
}

# 2. 检查 docker compose v2
docker compose version *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Err '未找到 docker compose v2，请升级 Docker Desktop 或安装 compose 插件'
    exit 1
}

Write-Info "环境检查通过：$(& docker --version)"
Write-Info "$(& docker compose version | Select-Object -First 1)"

# 3. 拉取预构建镜像（固定 digest，公开仓库无需登录）
Write-Info '拉取镜像 ...'
docker pull $Image
if ($LASTEXITCODE -ne 0) {
    Write-Err '镜像拉取失败：请检查网络能否访问阿里云容器镜像服务'
    exit 1
}

# 4. 启动容器
Write-Info '启动容器 ...'
docker compose up -d
if ($LASTEXITCODE -ne 0) {
    Write-Err '容器启动失败：请确认 11432 端口未被占用'
    exit 1
}

# 5. 输出状态
docker compose ps
Write-Info '完成。MCP 已监听 127.0.0.1:11432'
