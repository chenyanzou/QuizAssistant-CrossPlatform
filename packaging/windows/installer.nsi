Unicode true
!include "MUI2.nsh"
Name "智能题库刷题助手"
OutFile "..\..\release\QuizAssistant-1.1.5-windows-x64-setup.exe"
InstallDir "$LOCALAPPDATA\Programs\QuizAssistant"
InstallDirRegKey HKCU "Software\QuizAssistant" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\QuizAssistant.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"
!macro CheckRunning
 check_running:
 System::Call 'kernel32::OpenMutexW(i 0x100000, i 0, w "Local\QuizAssistant-Desktop") p .r0'
 StrCmp $0 0 app_closed
 System::Call 'kernel32::CloseHandle(p r0)'
 IfSilent app_running
 MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "请先关闭正在运行的刷题助手，再安装或卸载。" IDRETRY check_running
 app_running:
 SetErrorLevel 2
 Quit
 app_closed:
!macroend
Function .onInit
 !insertmacro CheckRunning
FunctionEnd
Function un.onInit
 !insertmacro CheckRunning
FunctionEnd
Section "安装"
 SetOutPath "$INSTDIR"
 File /r "..\..\build\package\windows\*"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 CreateDirectory "$SMPROGRAMS\智能题库刷题助手"
 CreateShortcut "$SMPROGRAMS\智能题库刷题助手\智能题库刷题助手.lnk" "$INSTDIR\QuizAssistant.exe"
 CreateShortcut "$SMPROGRAMS\智能题库刷题助手\卸载.lnk" "$INSTDIR\Uninstall.exe"
 CreateShortcut "$DESKTOP\智能题库刷题助手.lnk" "$INSTDIR\QuizAssistant.exe"
 WriteRegStr HKCU "Software\QuizAssistant" "InstallDir" "$INSTDIR"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\QuizAssistant" "DisplayName" "智能题库刷题助手"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\QuizAssistant" "DisplayVersion" "1.1.5"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\QuizAssistant" "UninstallString" '"$INSTDIR\Uninstall.exe"'
 WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\QuizAssistant" "NoModify" 1
 WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\QuizAssistant" "NoRepair" 1
 SetRegView 32
 ReadRegStr $0 HKLM "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
 ReadRegStr $1 HKCU "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
 StrCmp $0 "" 0 runtime_done
 StrCmp $1 "" 0 runtime_done
 DetailPrint "安装微软 WebView2 运行时（首次安装需要联网）"
 ExecWait '"$INSTDIR\MicrosoftEdgeWebview2Setup.exe" /silent /install' $2
 IntCmp $2 0 runtime_done
 MessageBox MB_ICONEXCLAMATION "WebView2 运行时安装未完成。请联网运行安装目录中的 MicrosoftEdgeWebview2Setup.exe 后再启动。"
 runtime_done:
SectionEnd
Section "Uninstall"
 Delete "$DESKTOP\智能题库刷题助手.lnk"
 Delete "$SMPROGRAMS\智能题库刷题助手\智能题库刷题助手.lnk"
 Delete "$SMPROGRAMS\智能题库刷题助手\卸载.lnk"
 RMDir "$SMPROGRAMS\智能题库刷题助手"
 Delete "$INSTDIR\QuizAssistant.exe"
 Delete "$INSTDIR\Microsoft.Web.WebView2.Core.dll"
 Delete "$INSTDIR\Microsoft.Web.WebView2.WinForms.dll"
 Delete "$INSTDIR\WebView2Loader.dll"
 Delete "$INSTDIR\MicrosoftEdgeWebview2Setup.exe"
 Delete "$INSTDIR\licenses\WebView2-SDK-LICENSE.txt"
 Delete "$INSTDIR\licenses\WebView2-SDK-NOTICE.txt"
 Delete "$INSTDIR\licenses\Bootstrap-LICENSE.txt"
 Delete "$INSTDIR\licenses\ChartJS-LICENSE.md"
 Delete "$INSTDIR\licenses\PDFJS-LICENSE.txt"
 Delete "$INSTDIR\licenses\Mammoth-LICENSE.txt"
 RMDir "$INSTDIR\licenses"
 Delete "$INSTDIR\web\index.html"
 Delete "$INSTDIR\web\backup.cjs"
 Delete "$INSTDIR\web\native.js"
 Delete "$INSTDIR\web\bootstrap.min.css"
 Delete "$INSTDIR\web\bootstrap.bundle.min.js"
 Delete "$INSTDIR\web\chart.umd.min.js"
 Delete "$INSTDIR\web\web\ai-import-core.js"
 Delete "$INSTDIR\web\web\document-import.js"
 Delete "$INSTDIR\web\web\interface.css"
 Delete "$INSTDIR\web\web\morning.svg"
 Delete "$INSTDIR\web\web\vendor\mammoth.browser.min.js"
 Delete "$INSTDIR\web\web\vendor\pdf.min.mjs"
 Delete "$INSTDIR\web\web\vendor\pdf.worker.min.mjs"
 RMDir /r "$INSTDIR\web\web\vendor\cmaps"
 RMDir /r "$INSTDIR\web\web\vendor\standard_fonts"
 RMDir "$INSTDIR\web\web\vendor"
 RMDir "$INSTDIR\web\web"
 RMDir "$INSTDIR\web"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\QuizAssistant"
 DeleteRegKey HKCU "Software\QuizAssistant"
SectionEnd
