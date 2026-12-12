# 上游与修改说明

## 上游项目

| 项目 | 内容 |
| --- | --- |
| 上游名称 | Yakit |
| 上游仓库 | https://github.com/yaklang/yakit |
| 基线版本 | 1.4.9-1204（`package.json`） |
| 上游版权 | yaklang 及其贡献者 |
| 许可证 | AGPL-3.0 |

## 本项目

| 项目 | 内容 |
| --- | --- |
| 名称 | mini-yakit |
| 维护者 | YYX1000 |
| 仓库 | https://github.com/YYX1000/mini-yakit |
| 定位 | 仅保留 Web Fuzzer + MCP 取证的 Yakit 裁剪衍生版 |
| 许可证 | AGPL-3.0 |

本项目是独立的裁剪衍生版本，**不是** Yakit 官方项目，与 yaklang 无隶属、赞助或背书关系。“Yakit”仅用于说明来源。

## 版权声明

- 上游 Yakit：Copyright (c) yaklang 及其贡献者
- 本项目修改部分：Copyright (c) 2026 YYX1000

## 主要修改

- 裁剪为只保留 Web Fuzzer 页面和发包/响应能力
- 移除其他页面、插件仓库、Yakit Store、主题切换、AI 面板实现等
- 新增 stdio MCP 代理（5 个核心工具），支持智能体自动发包、截图取证
- 新增按行/比例定位截图与 4 张分段截图
- 新增 Docker + Xvfb 无头运行、自动进入默认项目、单端口 11432
- 精简 Docker 镜像（WQY 字体、裁剪系统库、引擎 xz 存储）
- 恢复裁剪误删的 `HTTPFuzzerHotPatch.module.scss`，补回 `@rjsf/core` 依赖
- 修复 create → execute 竞态与截图渲染时序

完整的源码差异可通过本仓库 Git 历史查看。

## AGPL-3.0 合规说明

1. **许可证保留**：上游 `LICENSE.md` 与版权声明保留，本项目整体继续按 AGPL-3.0 发布。
2. **源代码提供**：本仓库包含完整源代码；Docker 镜像由本仓库构建。通过网络提供镜像或服务时，应同时提供本仓库源代码与许可证。
3. **修改披露**：本文件列明相对上游的主要修改；具体差异见 Git 历史。
4. **无担保**：软件按“现状”提供，不提供任何明示或暗示担保。
5. **第三方组件**：Electron、yak 引擎等第三方组件保留其各自许可证；分发时请一并保留。
6. **商标**：本项目仅为说明来源引用 “Yakit”，不主张任何商标权利。

## 安全与授权

本项目仅用于已获得授权的渗透测试、红队评估和安全研究。使用者应确保目标、时间窗口和行为均在授权范围内；不得用于未授权访问、破坏或攻击。

## 上游同步

```bash
git remote add upstream https://github.com/yaklang/yakit.git
git fetch upstream
git merge upstream/master   # 按需处理冲突
```

本项目的 Docker/MCP 改动与上游 UI 裁剪可能产生冲突，合并前请在测试环境验证。
