# 原生安装包构建

共用最新 `index.html` 与 `web/`，打包阶段生成离线页面，原 HTML 与 C++ 后端保持独立。Windows 为 WinForms/WebView2，Android 为 Java/WebView。开发历史与打包方案见 `docs/2026-10-09-双端安装包计划.md`；1.1.0 修复及文档转换设计见 `docs/2026-10-10-刷题修复与AI文档导入.md`。

## 本机工具

- Node.js 24（执行页面生成与测试）。
- Windows .NET Framework csc 编译器、NSIS 3.0.4.1。
- JDK 17；Android SDK build-tools 36.0.0、platform android-36。
- WebView2 SDK 1.0.3650.58 和微软 WebView2 引导程序，首次构建由脚本下载至忽略目录。

`packaging/build.ps1` 接受 `-AndroidSdk`、`-JavaHome`、`-Nsis` 指定工具路径。离线第三方 Web 文件已纳入源码，无需 npm 安装。运行：

```powershell
node --test packaging/tests/backup.test.cjs packaging/tests/ai-import-core.test.cjs
node --test packaging/tests/native.test.cjs
./packaging/build.ps1
./packaging/tests/package-test.ps1
node packaging/tests/question-edit-regression.cjs
node packaging/tests/audit-regression.cjs
./packaging/tests/native-package-smoke.ps1
```

Android 私钥在 `build/signing/release.jks`，密码在同目录 `password.txt`。应使用本项目已有密钥，另一个电脑需自行安全迁入这些文件；不得把密钥或密码放入 Git。初次构建未找到密钥时会生成独立 RSA 密钥，使用不同密钥的 APK 无法覆盖已安装版本，请保持原密钥。升级时同时调整 APK versionCode/versionName、页面版本及安装器版本。

1.1.1 构建会清理 `build/package/web`、`windows`、`android` 生成目录，防止旧资源与旧 class 文件混入。已有 APK 时缺少原私钥将拒绝构建，避免误签成不能覆盖升级的新包；首次发布且没有历史 APK 时才生成密钥。清理不涉及 SDK 缓存、签名材料或测试资料。

## 验收

安装 Windows EXE 后先设置环境变量 `QUIZASSISTANT_TEST_PROFILE` 为仓库内临时目录，如 `build/package/test-profile-1.1.0`，再运行安装目录中的 `QuizAssistant.exe --test-port 9227`。该环境变量仅在显式启用测试端口时生效，不影响正常启动的用户资料。运行 `node packaging/tests/windows-test.cjs` 和 `node packaging/tests/windows-documents.cjs`。脚本依赖 Playwright，可用环境变量 `PLAYWRIGHT_MODULE` 指定其模块路径。本机默认复用 `D:/markdown编辑开发/node_modules/playwright`。

验收脚本会创建测试题库、刷题记录及模拟 AI 配置，原数据快照保存在忽略目录 `build/package/windows-original-data.json`；请在临时用户资料中运行，验收后恢复该快照。原生保存对话框由人工或桌面工具验收。

`native-package-smoke.ps1` 在工作区的 `build/package/install-audit` 安装 1.1.3，每次创建独立测试资料，检查运行中的安装/卸载保护、安装文件哈希、实际 WebView2 功能、覆盖安装后的数据持久化和卸载清理。测试结束恢复正常安装的注册信息与快捷方式；恢复前的注册/快捷方式快照分别保存在忽略目录中的 `install-integration-snapshot.json`、`install-links-snapshot.json`。需要本机正常程序已关闭。它使用复制的卸载器及 `_?=` 参数等待真实退出码，参考 [NSIS 官方文档](https://nsis.sourceforge.io/Docs/AppendixD.html)。

1.1.2 的按钮回归覆盖桌面与 390px 宽度，测试使用真实点击确认弹窗未被遮罩挡住，并检查保存、取消和连续查看→编辑。`question-edit-regression.cjs` 默认使用隔离 Chrome，也可设置 `EDIT_CDP_ENDPOINT` 连接专用测试资料中的 WebView2；请勿连接日常使用的数据资料。文档测试自动接收实际题数，无需设置 `documentCount`。

浏览器回归：`node packaging/tests/quiz-regression.cjs`（题量与统一结算）、`node packaging/tests/document-import.cjs`（文档及生成）。文档样例先用 `packaging/tests/make-document-fixtures.py` 生成，需 Python 的 python-docx、reportlab、Pillow。模型响应使用本机模拟服务，不消耗真实 API 密钥。

文档组件固定为 Mammoth 1.9.1、PDF.js 4.10.38 legacy，运行时不从 CDN 下载。组件、CMaps、标准字体位于 `web/vendor/`，许可证位于 `release/licenses/` 和字体目录。PDF 禁用 eval，题目按纯文本显示。升级依赖需验收文档解析、扫描渲染及原生资源路径。

构建输出 `release/`：Windows 安装 EXE、Android APK、SHA256。正常程序启动不启用远程调试。`build/` 中的 SDK、编译中间件、用户快照、日志、签名密钥都不纳入提交。

## 历史兼容

当前前端在 a4dab14 起已改为本地存储独立运行。C++/SQLite 服务是早期架构，最新题型设置、错题掌握和多科目进度主要位于前端，双端安装包不启动旧后端。网页与原生容器的存储隔离，新安装不会访问或覆盖网页旧数据。

## 1.1.3 界面与参赛归档

共用样式位于 `web/interface.css`，随双端离线资源打包。运行 `node packaging/tests/interface-regression.cjs` 检查桌面、390px 与 320px 导航、空表格布局、入口和背景设置。安装器卸载清单包含新增样式文件。

`python packaging/create-prompt-log.py` 生成明确标注日期与人工事项状态的两页日志参考稿；`python packaging/archive-competition.py` 在验证通过后复制归档所有版本安装包和白名单源码、验证记录，不删除原项目。
