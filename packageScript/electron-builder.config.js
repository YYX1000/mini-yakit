// app 信息配置
let appInfoOption = null
let files = null
// 需要固定包含在构建包中的文件（不受 files 选项的影响）
let fixedFile = ['app/assets/yakitlogo.png', 'app/assets/导入模板.xlsx']

// 各平台图标配置
let macIcon = null
let linuxIcon = null
let winIcon = null
let nsisInstallerIcon = null
let nsisUninstallerIcon = null

// 生成构建包的自定义配置
appInfoOption = {
  appId: 'io.yaklang.yakit',
  productName: 'Yakit',
  copyright: 'Copyright © 2024 yaklang.io',
}
files = ['!app/assets/**/*', 'app/assets/yakit-close.png', 'app/assets/yakitlogo*', ...fixedFile]
macIcon = 'app/assets/yakitlogo.icns'
linuxIcon = 'app/assets/yakitlogo.icns'
winIcon = 'app/assets/yakitlogo.ico'
nsisInstallerIcon = 'app/assets/yakitlogo.ico'
nsisUninstallerIcon = 'app/assets/yakitlogo.ico'

const configOption = {
  ...(appInfoOption || {}),
  /** @description extraFiles 可以在各自平台独立配置 */
  extraFiles: [
    { from: 'bins/scripts/auto-install-cert.zip', to: 'bins/scripts/auto-install-cert.zip' },
    { from: 'bins/scripts/start-engine.zip', to: 'bins/scripts/start-engine.zip' },
    { from: 'bins/flag.txt', to: 'bins/flag.txt' },
    { from: 'bins/engine-version.txt', to: 'bins/engine-version.txt' },
    { from: 'bins/engine-build-type.txt', to: 'bins/engine-build-type.txt' },
    {
      from: 'bins/resources',
      to: 'bins/resources',
      filter: ['**/*', '*.txt'],
    },
    {
      from: 'bins/database/',
      to: 'bins/database/',
      filter: ['**/*', '*.txt', '*.gzip', '!*.db'],
    },
  ],
  directories: {
    buildResources: 'resources',
    output: 'release/',
    app: '.',
  },
  files: [
    '**/*',
    '!.mimosa{,/**/*}',
    '!.omx{,/**/*}',
    '!.history{,/**/*}',
    '!app/main/**/*',
    'dist/electron/**/*',
    '!dist/.electron-*/**/*',
    '!dist/electron/**/*.map',
    '!dist/electron/metafile.json',
    '!tsconfig.electron.json',
    '!tsconfig.preload.json',
    '!e2e/**/*',
    '!reports/**/*',
    '!report/**/*',
    ...(files || []),
    '!bins/**/*',
    '!release/**/*',
    '!cache{,/**/*}',
    '!p0{,/**/*}',
    '!yak.exe',
    '!nul',
    '!.github/**/*',
    '!.agents/skills{,/**/*}',
    '!.zcode/plans{,/**/*}',
    '!.vscode{,/**/*}',
    '!AGENTS.md',
    '!docs{,/**/*}',
    '!bots{,/**/*}',
    '!packageScript{,/**/*}',
    '!multibuilder/**/*',
    '!scripts/**/*',
    '!buildutil/**/*',
    '!buildHooks/**/*',
    '!build/**/*',
    '!backups/**/*',
    '!app/renderer/src/**/*',
    '!app/renderer/vite-plugins/**/*',
    '!app/renderer/pages/.link-module-manifest.json',
    '!cli/*',
    '!**/*.p12',
    '!imgs/**/*',
    '!vitest.config.ts',
    '!package.json.pre-commit.bak',
    '!.npmrc',
    '!.lintstagedrc.json',
    '!.prettierignore',
    '!.prettierrc.js',
    '!prettier.config.js',
    '!ELECTRON_GUIDE.md',
    '!README*',
    '!node_modules/**/*.{md,markdown,d.ts,d.cts,d.mts,map}',
    '!node_modules/**/{test,tests,__tests__,docs,doc,example,examples,coverage}/**/*',
  ],
  compression: 'maximum',
  electronLanguages: ['zh-CN', 'zh-TW', 'zh_CN', 'zh_TW', 'en-US', 'en'],
  asar: true,
  asarUnpack: ['dist/electron/resources/screenshots/*.node', 'dist/electron/resources/vendor/extVendor/**/*'],
  publish: [
    {
      provider: 'generic',
      url: 'https://yaklang.oss-cn-beijing.aliyuncs.com/yak/latest/',
    },
  ],
  mac: {
    // category: "public.app-category.developer-tools",
    hardenedRuntime: true,
    gatekeeperAssess: false,
    entitlements: 'packageScript/plist/entitlements.mac.plist',
    entitlementsInherit: 'packageScript/plist/entitlements.mac.plist',
    target: [{ target: 'dmg', arch: ['x64', 'arm64'] }],
    icon: macIcon,
  },
  linux: {
    target: [{ target: 'AppImage', arch: ['x64', 'arm64'] }],
    icon: linuxIcon,
  },
  win: {
    target: [{ target: 'nsis', arch: ['x64'] }],
    icon: winIcon,
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    deleteAppDataOnUninstall: true,
    allowToChangeInstallationDirectory: true,
    installerIcon: nsisInstallerIcon,
    uninstallerIcon: nsisUninstallerIcon,
    unicode: true,
    include: 'build/yakit_build.nsh',
    license: 'LICENSE.md',
    warningsAsErrors: false,
    createDesktopShortcut: false,
    createStartMenuShortcut: true,
    differentialPackage: false,
  },
  beforePack: 'packageScript/buildHook/before-pack.js',
  artifactBuildStarted: 'packageScript/buildHook/nsis-compression-progress.js',
  // 静态 AppImage runtime，无需目标系统安装 libfuse2（Kali / Ubuntu 24.04+ 等）
  toolsets: {
    appimage: '1.0.3',
  },
  releaseInfo: {
    releaseName: '${version}',
    releaseNotes: 'view github release: https://github.com/yaklang/yakit/releases',
  },
}

// extraFiles 是否配置-构建兼容旧平台的扩展文件
const isLegacy = process.env.YAKIT_LEGACY == 'true'
if (isLegacy) {
  configOption.extraFiles.push({
    from: 'bins/yakit-system-mode.txt',
    to: 'bins/yakit-system-mode.txt',
  })
}

// 内置引擎开关：off 时不打包引擎元数据；本地默认 off，CI 的打包 workflow 按 engine 输入设置 on
// （正式发版由 release-finalize 的 finalize 阶段注入引擎，不走 before-pack 的这个开关）
const builtinEngineMode = (process.env.YAKIT_BUILTIN_ENGINE || 'off').toLowerCase()
if (builtinEngineMode === 'off') {
  configOption.extraFiles = configOption.extraFiles.filter(
    (file) => file.to !== 'bins/engine-version.txt' && file.to !== 'bins/engine-build-type.txt',
  )
}

// 是否执行公证流程
const autoDiscoveryIdentity = process.env.CSC_IDENTITY_AUTO_DISCOVERY
if (autoDiscoveryIdentity == 'true') {
  /** 提取公证关键信息，判断是否有执行公证的环境 */
  const { APPLE_ID, APPLE_TEAM_ID, APPLE_APP_SPECIFIC_PASSWORD, CERT_BASE64, CERT_PASSWORD } = process.env
  if (APPLE_ID && APPLE_TEAM_ID && APPLE_APP_SPECIFIC_PASSWORD && CERT_BASE64 && CERT_PASSWORD) {
    configOption.afterSign = 'packageScript/buildHook/after-sign.js'
  }
}

module.exports = { ...configOption }
