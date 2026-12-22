# 智能题库刷题助手

## Android 1.1.6 状态栏与透明度

先备份学习数据，再用 [Android 1.1.6](release/QuizAssistant-1.1.6-android.apk) 覆盖安装。版本代码为 8，沿用 1.1.5 签名。Windows 安装包保持原版本。

系统状态栏使用浅底深色图标。首页「个性化设置」中可分别调节顶部导航和刷题卡的透明度，默认 40% 和 55%。设置背景图后生效，支持实时预览、自动保存及备份恢复。题目、答案与控件单独保护对比度。

在项目根目录运行 `./packaging/build.ps1 -AndroidOnly` 可单独构建 Android，运行 `./packaging/tests/package-test.ps1` 可核对包内资源。发布时只分享 APK，请勿分享含签名文件的整个工程。

中文离线刷题应用：JSON 题库、五种题型、顺序/随机练习、模拟考试、错题重做、多科目进度、AI 解析/检校/出题和学习统计。

## 1.1.5 题目收藏与背景虚化

- [Windows x64 免安装版](release/QuizAssistant-1.1.5-windows-x64.zip) 需完整解压，再运行 `QuizAssistant.exe`。依赖 Microsoft Edge WebView2 运行时。与原 Windows 安装版共用本机学习数据，请先关闭旧版并备份数据。
- [离线预览](离线预览.html) 可直接打开，需保留同目录下的 `web/` 和 `packaging/web/vendor/`。预览的数据与 Windows 客户端分开保存。
- 刷题时点击题型右侧的「☆ 收藏」，再次点击可取消。打开「我的收藏」可按题库筛选，点击题干查看选项、答案与解析。点击列表里的星标只取消收藏。编辑原题后收藏随之更新，删除原题会移除对应收藏。
- 首页展开「个性化设置 · 背景图片与虚化」，选择本地图片或应用图片地址，拖动滑块预览 0–20 px 的虚化效果。0 表示关闭，「恢复默认」会同时重置背景图和虚化强度。
- 新版学习备份包含收藏、背景图片和虚化值。可读取旧版备份，恢复操作会替换本机数据。旧备份缺少的收藏和虚化设置会被清空。请使用新版恢复新版备份。
- 修复了切换题库后题量归零、错题范围切换后可用题量不更新、再来一次误清全部分类存档、判断题选项中特殊字符显示和选择异常。

- [Android 1.1.5 安装包](release/QuizAssistant-1.1.5-android.apk) 已使用原证书签名，版本代码为 7。升级前请备份学习数据，直接覆盖安装。尚未进行安卓真机安装测试。

运行 `node --test packaging/tests/*.test.cjs` 检查备份、原生桥接、题目导入、收藏、背景和刷题回归。浏览器测试需要 Chrome 和 Playwright。双端资源由 `node packaging/prepare-web.cjs` 从 `index.html` 和 `web/` 生成。`release/` 中 1.1.4 的 APK 和 Windows 安装器不含本次更新。

## 历史安装版 1.1.3

- [Windows x64 安装程序](release/QuizAssistant-1.1.3-windows-x64-setup.exe)
- [Android APK](release/QuizAssistant-1.1.3-android.apk)
- [安装与使用说明](release/安装与使用说明.md)
- [本次界面优化及验证记录](release/1.1.3-界面优化与验证记录.md)
- [SHA256 校验值](release/SHA256SUMS.txt)

Windows 使用 WinForms + WebView2，Android 使用系统 WebView。两端共用最新前端并内置离线 Bootstrap/Chart.js。学习数据保存在本机，可通过备份/恢复迁移；API 密钥不进入备份。AI 使用用户自己的服务配置并需要联网。

1.1.3 统一浅色与深绿界面、字体和间距，增加首页练习入口和手机横向导航，修复空题库/空错题本提示的表格布局。历史安装包保留在 `release/`，参赛材料复制归档至 `项目参赛/`。

1.1.2 修复刷题中“修改此题”报错和题库管理弹窗被遮罩挡住的问题。Word/PDF 转换取消固定题数，由 AI 根据资料识别题目，转换后显示实际返回并通过校验的题数；原文包含现成题目时优先完整提取，包括主观题。

## 网页与源码

`index.html` 自 a4dab14 起使用 localStorage 独立运行，不依赖 C++ 服务。网页与安装版数据相互隔离。

`quiz_server.cpp`、`database.cpp`、`ai_service.cpp` 和 `CMakeLists.txt` 保留早期 C++17 / cpp-httplib / SQLite / libcurl 后端。最新错题掌握、多科目续做和题型数量配置在前端实现，安装版不启动旧服务。

- `packaging/windows/`：原生容器与 NSIS 安装器。
- `packaging/android/`：Java Activity、清单与图标。
- `packaging/web/`：原生桥、备份逻辑与离线资源。
- `packaging/tests/`：备份与安装版功能验收。
- `packaging/build.ps1`：构建、签名与校验值生成。
- `release/`：安装包、说明与验证记录。

构建详情见 [packaging/README.md](packaging/README.md)，开发演变见 [双端安装包计划](docs/2026-10-09-双端安装包计划.md)。Android 私钥、用户数据及构建中间件不进入 Git。第三方依赖许可证见 `release/licenses/`。
