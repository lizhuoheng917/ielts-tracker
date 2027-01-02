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
- 最新签名包（`v0.2.5` / `versionCode 8`）：`d:\lexi项目\ielts-tracker\dist-apk\lexi-tracker-release.apk`（`10.63 MB`，`11146278` bytes，APK Signature Scheme v3）
- 最新 SHA-256：`e5d1188b77dc510164b6e63e52382d078f2cf01c8b45d1494ec8347a8cfe5a7a`
- 独立托管源站：`https://lexi-tracker-downloads.pages.dev/tracker/android-latest.json`
- 公网反代清单：`https://tracker.zhuoheng.me/downloads/android-latest.json`
- 最新版本化 APK：`https://tracker.zhuoheng.me/downloads/lexi-tracker-v0.2.5-8.apk`
- 前端热更清单：`https://tracker.zhuoheng.me/downloads/web-latest.json`（基线 `0.2.5-base`，`0.76 MB` / `792750` bytes，SHA-256 `a64bed9529af025ffbf51a55691f9f66749b9b56ef11bbfc8a2b7dcd698b9ef7`）
- 历史版本：`v0.2.4 (7)` SHA-256 `e9c432e2aca4c216a706c300147b5a16cb4d5da5ad5ac3081654cac7bb20c42b`；`v0.2.3 (6)` SHA-256 `8ff6fdc58404278fbb878474d558df4d6659feb787976b79121cf14b48fc70ed`；`v0.2.2 (5)` SHA-256 `35dfe8c832b4aa463a3221f26e6f89296ae5051bfc3254b41e96a1965c0761c5`；`v0.2.0 (3)` SHA-256 `f17ec7be955a9422a883acf3278527b88b4bff4e27b40a91aa3a21834728d58f`；`v0.1.1 (2)` SHA-256 `e1244a94778dac838a58d6f14b9df2302ff233fa93b001dafebebe2dfc953b41`；`v0.1.0 (1)` SHA-256 `8756ee48ff5f226045346fb2391ea3a0842cb90a0cede586d571c30fb2f35f8d`

## v0.2.5 Android P0+P1 权限与后台保护升级（已完成）
- [x] 清单与系统能力：新增 `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`、`SCHEDULE_EXACT_ALARM`、`ACCESS_NETWORK_STATE`、`VIBRATE`、`FOREGROUND_SERVICE_SPECIAL_USE`；`NotificationBootReceiver` 监听 `SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED` 立即升级重排闹钟
- [x] 精确闹钟 + 电池优化 + 网络感知 + 震动反馈：`NotificationHelper.java` 优先 `setExactAndAllowWhileIdle` 并优雅降级；`AppNotificationsPlugin.java` 暴露 `requestIgnoreBatteryOptimizations`、`openExactAlarmSettings`、`triggerHaptic` 及状态字段；`WebBundleUpdaterPlugin.java` 断网跳过 OTA 下载并上报网络状态
- [x] 专注计时器前台保活：新增 `FocusTimerService.java`（`specialUse` + `PROPERTY_SPECIAL_USE_FGS_SUBTYPE`）与 `FocusTimerPlugin.java`，前端新增 `src/lib/nativeFocusTimer.ts` 与全局 `FocusTimerNativeBridge.tsx`（含后台结束高优通知与启停/完成震动反馈）
- [x] 后台保护自检面板：`NotificationsSettingsCard.tsx` 原生端新增紧凑「后台运行保护 / 准时闹钟提醒」状态项与一键跳转按钮；`nativeNotifications.ts` 补齐 `'timer' -> '/timer'` 路由映射与单测
- [x] 门禁、部署与公网核验：`npm run verify:release`（371 文件 0 warning / 0 error）+ `verify-sw-contract` 全绿；Tracker Web 部署 `https://14026167.ielts-tracker-6km.pages.dev`；Release APK `v0.2.5 (8)` 与基线 OTA `0.2.5-base` 共存于 `lexi-tracker-downloads` 且 4 个公网 URL 均 `HTTP 200`（字节数与源站 SHA-256 严格一致）

## v0.2.4 自托管前端静默热更新（OTA）底座（已完成）
- [x] 原生插件 `WebBundleUpdaterPlugin.java`：在 `MainActivity.onCreate()` 的 `super.onCreate()` 前调用 `prepareBundleBeforeBridgeStart()`；支持 APK 升级清缓存、Option 1 下次冷启动自动激活、10s 看门狗 + 下次启动防白屏自动回滚、HTTPS 域名白名单 + SHA-256 流式校验、Zip-Slip 路径校验与 Windows `\` 分隔符归一化
- [x] 前端运行时与紧急提示：`src/lib/nativeWebOta.ts`（`BUILTIN_WEB_OTA_VERSION='0.2.4-base'`）、`src/lib/nativeWebOta.test.ts`（4 组单测全过）、`NativeWebOtaBanner.tsx`（仅 `urgent: true` 热修显示「立即刷新」，常规更新全程无感）
- [x] 反代与共存发布脚本：`functions/downloads/[[path]].js` 新增 `web-latest.json` 与 `lexi-tracker-web-*.zip` 放行；`publish-android-update.ps1` 与新增 `publish-web-ota.ps1` 共享 `dist-apk\downloads-cache\tracker\` 并自动从源站补齐对方清单/文件，避免互相覆盖
- [x] 验证与公网核验：`npm run verify:release`（369 文件 0 warning / 0 error）+ `verify-sw-contract` 全绿；Tracker Web 部署 `https://a59cd743.ielts-tracker-6km.pages.dev`；Release APK `v0.2.4 (7)` 与基线 OTA `0.2.4-base` 共存于 `lexi-tracker-downloads` 且 4 个公网 URL 字节数/SHA-256 严格一致（云安卓截图按用户要求跳过）

## v0.2.3 弹窗防重叠、首次通知引导与 iOS 日期/时间框归一化（已发布，云安卓离线待复测）
- [x] 通知设置弹窗右上角重叠修复：`NotificationsSettingsCard.tsx` 改用 `showCloseButton={false}` + `DialogHeader` 流内并排「收件箱」与 `DialogClose` 关闭按钮，彻底消除小屏重叠；同步审计并修复 `Settings.tsx`、`WorkspaceSettingsCard.tsx`、`PlanDialogs.tsx`、`PlanFormDialog.tsx`、`WordsPlanIntentDialog.tsx`、`Dashboard.tsx` 中 `sm:pr-12`/`md:pr-12` 留白被覆盖及 `p-0` 弹窗内 `DialogFooter` 缺 `mx-0 mb-0` 问题
- [x] 初次登录系统通知权限引导：新增 `NotificationPermissionGuideModal.tsx`（挂于 `App.tsx`，通过 `hasActiveOnboardingModal` 避开数据绑定与新用户功能引导弹窗）；`nativeNotifications.ts` 与 `webNotifications.ts` 新增按账号+版本记录的提示状态 helper 及单测（`webNotifications.test.ts`）
- [x] iPhone Safari / Android WebView 日期与时间框归一化：`input.tsx` 对 `date`/`time`/`datetime-local` 切换 `flex items-center appearance-none overflow-hidden`；`index.css` `@layer base` 归一化 `::-webkit-date-and-time-value` 与 `::-webkit-datetime-edit`；`NotificationsSettingsCard.tsx`、`Settings.tsx`、`PlanFormDialog.tsx`、`PracticeTabPanel.tsx`、`TimerRecordList.tsx`、`Words.tsx` 补齐 `min-w-0` 容器约束与 `text-base sm:text-sm`
- [x] 门禁、部署与公网核验：`npm run verify:release`（366 文件 0 warning / 0 error）+ `verify-sw-contract` 全绿；Tracker Web 部署 `https://26e72009.ielts-tracker-6km.pages.dev`；Release APK `v0.2.3 (6)` v3 签名并发布至 `lexi-tracker-downloads`（`https://f7ef2372.lexi-tracker-downloads.pages.dev`）；公网 `android-latest.json` 与 `lexi-tracker-v0.2.3-6.apk` 均 `HTTP 200` 且 `Content-Length: 11126810` 严格一致
- [ ] 云安卓复测暂 blocked：`cloudflared access token` 有效且隧道监听正常，但重启 `cloudflared`（含代理/直连）与重置本机 `adb` 后，远端 `127.0.0.1:15555` 仍返回 `device offline`（疑似 `simon-tw-01` 上的 ReDroid 容器/adbd 需重启），未启动本地 AVD

## v0.2.2 深度写作保活、iOS PWA 通知检测与设置弹窗化（已完成）
- [x] Android 后台保活与完成通知：新增 `AiKeepAliveService`（`shortService` + `onTimeout` 保护）、`AiKeepAlivePlugin`、`NotificationHelper.CHANNEL_AI_PROGRESS`，前端 `src/lib/nativeAiKeepAlive.ts`（引用计数 + Web Screen Wake Lock + 后台完成通知）接入 `learnerAiTaskCoordinator.ts`
- [x] Web/iOS 主屏 PWA 系统通知检测：新增 `src/lib/webNotifications.ts` + `src/lib/webNotifications.test.ts`（6 组单测全过），在 `NotificationsProvider` 同步 `webSupport` 并在授权后推送新消息
- [x] 紧凑通知入口卡片 + 弹窗：重构 `NotificationsSettingsCard.tsx` 为单行入口卡片（点击打开滚动弹窗，含快捷时间预设 `08:00/12:30/20:00/21:30`、收件箱快捷按钮、恢复默认及 `DialogFooter` `mx-0 mb-0` 边距修复）
- [x] 发布与核验：`npm run verify:release`（365 文件 0 warning / 0 error）+ `verify-sw-contract` 全绿；Tracker Web 部署 `https://abb10614.ielts-tracker-6km.pages.dev`；避开 `v0.2.1-4` 同名 `immutable` 缓存问题，升至 `v0.2.2 (5)` 并实测公网清单与 APK 字节数完全一致（`11125518` bytes）；云安卓 `127.0.0.1:15555` 核验弹窗完全不透明、底栏边距清晰、0 应用崩溃

## v0.2.0 Phase 2 信息提醒与通知中心（已完成）
- [x] 原生通知引擎完整移植：`NotificationHelper`、`NotificationAlarmReceiver`、`NotificationBootReceiver`、`NotificationSyncWorker`（15m 后台拉取，`p_product='tracker'`，独立 `lexi_tracker_notifications` / `lexi_tracker_push_sync`）、`AppNotificationsPlugin`、`ic_stat_lexi` 图标与 `POST_NOTIFICATIONS` / `RECEIVE_BOOT_COMPLETED` 权限
- [x] 系统栏浅/深色对比度修复：`MainActivity` 接入 `WindowInsetsControllerCompat`（云安卓浅色模式下顶/底系统图标已实测清晰显示为深灰色）
- [x] 前端通知运行时与 UI：`src/lib/nativeNotifications.ts`（复用云端 `user_notification_preferences` 与 push RPC）、`NotificationsProvider`、`NotificationsInboxDialog`、`NotificationsSettingsCard`（挂载于 `/settings`），以及 `Sidebar` / `MobileNav` 铃铛按钮与未读角标
- [x] 单测与门禁：`src/lib/nativeNotifications.test.ts` + `npm run verify:release`（362 个文件 0 warning / 0 error）+ `verify-sw-contract` 全绿
- [x] 云安卓 `127.0.0.1:15555` 实测 `v0.2.0` 冷启动 `1.63s`、首页铃铛、通知收件箱弹窗、跳转 `/settings`、浅色系统栏对比度均正常且 `0` 崩溃
- [x] Supabase 浏览器核查：`Leaked Password Protection` 当前为 Free 套餐限制（保存返回 HTTP 402，提示需 Pro Plan 以上），未升级付费

## v0.1.1 AI 连接与安全加固（已完成）
- [x] 服务端 `lexi-ai-gateway` v58 与 `lexi-account-delete` v9 已部署上线（`olkvqmnuyxuddgpcordp`），正式生产域自动放行 `https://localhost`（实测 `OPTIONS` 预检返回 `204` + `ACAO: https://localhost`，恶意来源 `https://evil.example` 返回 `403`）
- [x] 服务端 `default` → `secondary` 自动降级逻辑上线（仅非视觉文本请求遇到 `provider_rate_limited` / `provider_unavailable` 时触发；待后续配置 `LEXI_AI_DEEPSEEK_API_KEY` 后生效）
- [x] 双端前端加固：Words 新增 30s 超时与 401 刷新重试；Tracker 新增 60s 临期刷新 + 401 刷新重试、`origin_not_allowed` 明确映射、AI 外链走原生浏览器、原生端前台生成提示
- [x] 双端 Web、Tracker `v0.1.1` APK 更新通道均已部署并核验 SHA-256，云安卓 `127.0.0.1:15555` 双 App 冷启动均 `Status: ok` 且 `0` 崩溃
- [ ] 待办可选项：Supabase Auth 控制台 `Leaked Password Protection` 需在浏览器登录后检查开启（取决于套餐权限）；按需补充 `LEXI_AI_DEEPSEEK_API_KEY` 启用备用模型降级
