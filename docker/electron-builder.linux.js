// Docker 专用 electron-builder 配置：
// 1. 只打 linux dir（不需要 AppImage toolset）
// 2. Linux icon 直接用 PNG，避免 electron-builder 下载 icons 工具集（GitHub）
// 3. 关闭 publish，避免任何额外的网络请求
const base = require('../packageScript/electron-builder.config.js')

const config = {
  ...base,
  publish: [],
  // docker/ 只用于镜像构建，不放进 app.asar
  files: [...(base.files || []), '!docker{,/**/*}'],
  // 直接用 yarn install 下载好的本地 Electron（Linux 构建机上是 electron Linux 版），
  // 避免 electron-builder 再去 GitHub Releases 下载一遍。
  electronDist: 'node_modules/electron/dist',
  linux: {
    ...(base.linux || {}),
    target: [{ target: 'dir', arch: ['x64'] }],
    icon: 'app/assets/yakitlogo.png',
  },
}

// 去掉 toolsets（AppImage 专用），避免 electron-builder 下载额外工具集
delete config.toolsets

module.exports = config
