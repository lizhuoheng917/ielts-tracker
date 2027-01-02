# Lexi Tracker 转安卓 APP 进度记录（progress.md）

## 总体目标
将 `d:\lexi项目\ielts-tracker` 通过 Capacitor 7 转化为独立签名、独立在线更新通道的 Android APP（`me.zhuoheng.lexi.tracker`，首版 `v0.1.0` / `versionCode 1`），修复排查出的核心缺陷，并通过 Playwright 5 视口扫描与台湾云安卓（`127.0.0.1:15555`）双尺寸实测后发布上线。

> 保留说明：工作区原有的 `2026-12-30-tracker-lazy-loading-transition` 改动已全部保留并一并核验提交。

## 阶段清单
- [x] Step 1：接入 Capacitor 7 与原生工程初始化（130 份深浅色图标与启动页已生成）
- [x] Step 2：Android 原生容器加固与自定义插件（`MainActivity`、`AppUpdaterPlugin`、`AppLauncherPlugin`、`queries` 查包）
- [x] Step 3：前端原生运行时层与核心缺陷修复（后台计时时钟校准、邮件回调 origin、`LexiApp/1.0` UA、PWA 隔离、900px 侧栏断点、跨 App 唤起、原生文件分享）
- [x] Step 4：独立下载反代 `functions/downloads/[[path]].js`、专属 Keystore（`D:\Android\keystore\lexi-tracker-release.jks`）、本地构建/发版脚本
- [x] Step 5：单元测试 + 全量 `verify:release` + `verify-sw-contract` + 5 视口 Playwright 扫描（50 组 0 溢出、0 真实裁剪）
- [x] Step 6：本地签出 Release APK + 台湾云安卓 `127.0.0.1:15555` 双尺寸实测 + `logcat` 核验（0 条 `FATAL` 崩溃，显示参数已重置）
- [x] Step 7：创建并发布 `lexi-tracker-downloads`、部署主站 `ielts-tracker` 反代、提交推送 GitHub 并完成公网复测

## 产物与线上端点
- 本地签名包：`d:\lexi项目\ielts-tracker\dist-apk\lexi-tracker-release.apk`（`9.84 MB` / `10321852 bytes`，APK Signature Scheme v3）
- SHA-256：`8756ee48ff5f226045346fb2391ea3a0842cb90a0cede586d571c30fb2f35f8d`
- 独立托管源站：`https://lexi-tracker-downloads.pages.dev/tracker/android-latest.json`
- 公网反代清单：`https://tracker.zhuoheng.me/downloads/android-latest.json`
- 版本化 APK：`https://tracker.zhuoheng.me/downloads/lexi-tracker-v0.1.0-1.apk`
