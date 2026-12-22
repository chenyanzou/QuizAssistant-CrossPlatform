param(
 [switch]$AndroidOnly,
 [string]$SigningDirectory='',
 [string]$AndroidSdk='D:\android-sdk',
 [string]$JavaHome='D:\java\jdk-17.0.20+8',
 [string]$Nsis='C:\Users\chenyanzou\AppData\Local\electron-builder\Cache\nsis-3.0.4.1\nsis-3.0.4.1-1mx3n\makensis.exe'
)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
Set-Location -LiteralPath $root
function Run([string]$exe,[string[]]$arguments) { & $exe @arguments; if($LASTEXITCODE -ne 0){throw "Command failed: $exe ($LASTEXITCODE)"} }
function ResetGeneratedDirectory([string]$relative) {
 $packageRoot=[IO.Path]::GetFullPath((Join-Path $root 'build/package'))
 $target=[IO.Path]::GetFullPath((Join-Path $root $relative))
 if(!$target.StartsWith($packageRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw "Not a package output directory: $target"}
 if(Test-Path -LiteralPath $target){Remove-Item -LiteralPath $target -Recurse -Force}
 New-Item -ItemType Directory -Force -Path $target | Out-Null
}
$keys=if($SigningDirectory){$SigningDirectory}else{Join-Path $root 'build/signing'}
if(($SigningDirectory -or (Test-Path '../安卓软件迭代/QuizAssistant-1.1.3-android.apk')) -and !(Test-Path "$keys/release.jks")){throw 'Original signing key required for upgrade.'}
if(!(Test-Path "$keys/release.jks") -and (Get-ChildItem -LiteralPath (Join-Path $root 'release') -Filter '*-android.apk')){throw 'Existing Android releases found: restore the original signing key before building an upgrade.'}
if((Test-Path "$keys/release.jks") -and !(Test-Path "$keys/password.txt")){throw 'Signing password file is missing.'}
ResetGeneratedDirectory 'build/package/android'
Run 'node' @('packaging/prepare-web.cjs')
if(!$AndroidOnly) {
ResetGeneratedDirectory 'build/package/windows'
if(!(Test-Path 'build/package/webview2/lib/net462/Microsoft.Web.WebView2.Core.dll')) {
 Invoke-WebRequest 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3650.58/microsoft.web.webview2.1.0.3650.58.nupkg' -OutFile build/package/webview2.zip
 Expand-Archive build/package/webview2.zip build/package/webview2 -Force
}
if(!(Test-Path 'build/package/MicrosoftEdgeWebview2Setup.exe')) {
 Invoke-WebRequest 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile build/package/MicrosoftEdgeWebview2Setup.exe
}
$win=Join-Path $root 'build\package\windows'
New-Item -ItemType Directory -Force $win | Out-Null
Copy-Item build\package\web $win -Recurse -Force
Copy-Item build\package\webview2/lib/net462/Microsoft.Web.WebView2.Core.dll,build\package\webview2/lib/net462/Microsoft.Web.WebView2.WinForms.dll $win -Force
Copy-Item build\package\webview2/runtimes/win-x64/native/WebView2Loader.dll $win -Force
Copy-Item build\package\MicrosoftEdgeWebview2Setup.exe $win -Force
New-Item -ItemType Directory -Force "$win\licenses" | Out-Null
Copy-Item release/licenses/* "$win\licenses" -Force
$framework='C:\Windows\Microsoft.NET\Framework64\v4.0.30319'
Run "$framework\csc.exe" @('/nologo','/target:winexe','/platform:x64','/optimize+',"/out:$win\QuizAssistant.exe","/reference:$framework\System.Net.Http.dll",'/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll','/reference:System.Web.Extensions.dll',"/reference:$win\Microsoft.Web.WebView2.Core.dll","/reference:$win\Microsoft.Web.WebView2.WinForms.dll",(Join-Path $root 'packaging\windows\QuizAssistant.cs'))
Push-Location packaging/windows
try {Run $Nsis @('/INPUTCHARSET','UTF8','installer.nsi')}finally{Pop-Location}
}
$android='build\package\android' # aapt2 on Windows cannot read Chinese absolute asset paths
$tools=Join-Path $AndroidSdk 'build-tools\36.0.0'
$jar=Join-Path $AndroidSdk 'platforms\android-36\android.jar'
$env:JAVA_HOME=$JavaHome
New-Item -ItemType Directory -Force "$android\classes","$android\dex","$android\assets" | Out-Null
Copy-Item build\package\web "$android\assets" -Recurse -Force
Copy-Item release/licenses "$android\assets" -Recurse -Force
Run "$tools\aapt2.exe" @('compile','--dir','packaging\android\res','-o',"$android\resources.zip")
Run "$tools\aapt2.exe" @('link','-o',"$android\base.apk",'--manifest','packaging\android\AndroidManifest.xml','-I',$jar,'--auto-add-overlay',"$android\resources.zip")
Run "$JavaHome\bin\javac.exe" @('-encoding','UTF-8','-source','8','-target','8','-classpath',$jar,'-d',"$android\classes",'packaging\android\MainActivity.java')
Run "$JavaHome\bin\jar.exe" @('cf',"$android\classes.jar",'-C',"$android\classes",'.')
Run "$tools\d8.bat" @('--release','--min-api','26','--lib',$jar,'--output',"$android\dex","$android\classes.jar")
Run "$JavaHome\bin\jar.exe" @('uf',"$android\base.apk",'-C',"$android\dex",'classes.dex')
# Windows aapt2 emits backslashes for nested assets; JDK jar emits valid slash paths.
Run "$JavaHome\bin\jar.exe" @('uf',"$android\base.apk",'-C',$android,'assets')
Run "$tools\zipalign.exe" @('-f','4',"$android\base.apk","$android\aligned.apk")
if(!$SigningDirectory){New-Item -ItemType Directory -Force $keys | Out-Null}
if(!(Test-Path "$keys\release.jks")) {
 $bytes=New-Object byte[] 24
 $rng=[Security.Cryptography.RandomNumberGenerator]::Create();$rng.GetBytes($bytes);$rng.Dispose()
 [IO.File]::WriteAllText("$keys\password.txt",[Convert]::ToBase64String($bytes),[Text.Encoding]::ASCII)
 Run "$JavaHome\bin\keytool.exe" @('-genkeypair','-keystore',"$keys\release.jks",'-storepass:file',"$keys\password.txt",'-keypass:file',"$keys\password.txt",'-alias','quizassistant','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=QuizAssistant Release, O=QuizAssistant, C=CN')
}
$version=([xml](Get-Content -Raw -Encoding utf8 packaging/android/AndroidManifest.xml)).manifest.versionName
$apk="release/QuizAssistant-$version-android.apk"
Run "$tools\apksigner.bat" @('sign','--ks',"$keys\release.jks",'--ks-pass',"file:$keys\password.txt",'--ks-key-alias','quizassistant','--out',$apk,"$android\aligned.apk")
Run "$tools\apksigner.bat" @('verify','--verbose','--print-certs',$apk)
Run "$tools\zipalign.exe" @('-c','4',$apk)
Get-ChildItem -LiteralPath release -File -Filter 'QuizAssistant-*' | Where-Object { $_.Extension -in '.apk','.exe','.zip' } |
 Get-FileHash -Algorithm SHA256 | ForEach-Object { "$($_.Hash.ToLower())  $([IO.Path]::GetFileName($_.Path))" } | Set-Content release/SHA256SUMS.txt -Encoding utf8
