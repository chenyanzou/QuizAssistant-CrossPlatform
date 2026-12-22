$ErrorActionPreference='Stop'
$root=Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
Set-Location -LiteralPath $root
$install=Join-Path $root 'build/package/install-audit'
$packageRoot=[IO.Path]::GetFullPath((Join-Path $root 'build/package'))
if(![IO.Path]::GetFullPath($install).StartsWith($packageRoot+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Unsafe isolated install path'}
$setup=Join-Path $root 'release/QuizAssistant-1.1.5-windows-x64-setup.exe'
$testProcess=$null
$profile=Join-Path $root ('build/package/test-profile-1.1.5-'+[Guid]::NewGuid().ToString('N'))
$results=[Collections.Generic.List[string]]::new()
function RunNode([string]$test) { & node $test; if($LASTEXITCODE -ne 0){throw "Failed: $test"} }
function RunInstaller {
 $p=Start-Process -FilePath $setup -ArgumentList @('/S',('/D='+$install)) -WindowStyle Hidden -PassThru -Wait
 if($p.ExitCode -ne 0){throw "Install failed: $($p.ExitCode)"}
}
function RunUninstaller {
 # NSIS normally relaunches an uninstaller from TEMP; copy it ourselves and
 # use _?= to wait for the actual exit code (NSIS Appendix D.1).
 $copy=Join-Path $root 'build/package/audit-uninstall.exe'
 Copy-Item -LiteralPath (Join-Path $install 'Uninstall.exe') -Destination $copy -Force
 $p=Start-Process -FilePath $copy -ArgumentList @('/S',('_?='+$install)) -WindowStyle Hidden -PassThru -Wait
 return $p.ExitCode
}
function StartTestApp {
 $env:QUIZASSISTANT_TEST_PROFILE=$profile
 $script:testProcess=Start-Process -FilePath (Join-Path $install 'QuizAssistant.exe') -ArgumentList '--test-port 9227' -WindowStyle Hidden -PassThru
 for($i=0;$i -lt 50;$i++) {
  try{Invoke-RestMethod 'http://127.0.0.1:9227/json/version' | Out-Null;return}catch{Start-Sleep -Milliseconds 200}
 }
 throw 'Test WebView2 did not start'
}
function StopTestApp {
 if($script:testProcess -and !$script:testProcess.HasExited){$script:testProcess.CloseMainWindow() | Out-Null;if(!$script:testProcess.WaitForExit(10000)){$script:testProcess.Kill()}}
 $script:testProcess=$null
}
# Snapshot only the integration entries this installer writes. Restore them
# after the isolated test so the user's normal installation keeps its links.
$registry=@('HKCU:\Software\QuizAssistant','HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\QuizAssistant')
$snapshots=@{}
foreach($key in $registry){if(Test-Path -LiteralPath $key){$r=Get-Item -LiteralPath $key;$values=@{};foreach($name in $r.GetValueNames()){$values[$name]=@($r.GetValue($name),$r.GetValueKind($name))};$snapshots[$key]=$values}else{$snapshots[$key]=$null}}
$menu=Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs/智能题库刷题助手'
$links=@((Join-Path ([Environment]::GetFolderPath('Desktop')) '智能题库刷题助手.lnk'),(Join-Path $menu '智能题库刷题助手.lnk'),(Join-Path $menu '卸载.lnk'))
$linkBytes=@{};foreach($link in $links){$linkBytes[$link]=if(Test-Path -LiteralPath $link){[IO.File]::ReadAllBytes($link)}else{$null}}
$linkBytes | ConvertTo-Json -Depth 5 | Set-Content 'build/package/install-links-snapshot.json' -Encoding utf8
$menuExisted=Test-Path -LiteralPath $menu
$oldProfile=$env:QUIZASSISTANT_TEST_PROFILE
$oldEndpoint=$env:AUDIT_CDP_ENDPOINT
$oldEditEndpoint=$env:EDIT_CDP_ENDPOINT
$snapshots | ConvertTo-Json -Depth 8 | Set-Content 'build/package/install-integration-snapshot.json' -Encoding utf8
try {
 # Hold the actual application mutex: a silent installer must refuse safely.
 $created=$false;$mutex=[Threading.Mutex]::new($true,'Local\QuizAssistant-Desktop',[ref]$created)
 try {
  if(!$created){throw 'The normal Quiz Assistant is running; isolated test cannot start.'}
  $p=Start-Process -FilePath $setup -ArgumentList @('/S',('/D='+$install)) -WindowStyle Hidden -PassThru -Wait
  if($p.ExitCode -ne 2){throw "Running-app guard failed: $($p.ExitCode)"}
  $results.Add('安装器检测到运行中的应用，静默退出码 2')
 }finally{if($created){$mutex.ReleaseMutex()};$mutex.Dispose()}
 RunInstaller
 $version=(Get-ItemProperty -LiteralPath $registry[1]).DisplayVersion
 if($version -ne '1.1.5'){throw "Incorrect registered version: $version"}
 foreach($file in Get-ChildItem -LiteralPath (Join-Path $root 'build/package/windows') -File -Recurse){
  $relative=[IO.Path]::GetRelativePath((Join-Path $root 'build/package/windows'),$file.FullName)
  if((Get-FileHash -LiteralPath $file.FullName).Hash -ne (Get-FileHash -LiteralPath (Join-Path $install $relative)).Hash){throw "Installed file mismatch: $relative"}
 }
 $results.Add('实际 NSIS 安装成功，版本 1.1.5，安装文件哈希与构建逐项一致')
 StartTestApp
 RunNode 'packaging/tests/windows-test.cjs'
 RunNode 'packaging/tests/windows-documents.cjs'
 $env:EDIT_CDP_ENDPOINT='http://127.0.0.1:9227'
 RunNode 'packaging/tests/question-edit-regression.cjs'
 $env:AUDIT_CDP_ENDPOINT='http://127.0.0.1:9227'
 RunNode 'packaging/tests/audit-regression.cjs'
 $results.Add('实际安装后的 WebView2 核心、文档和新增审查回归通过')
 $exitCode=RunUninstaller
 if($exitCode -ne 2){throw "Running-app uninstall guard failed: $exitCode"}
 $results.Add('应用运行时卸载器安全拒绝，退出码 2')
 StopTestApp
 # Upgrade the isolated installation and confirm persisted bank contents.
 RunInstaller
 StartTestApp
 & node -e "const {chromium}=require('D:/markdown编辑开发/node_modules/playwright');(async()=>{const b=await chromium.connectOverCDP('http://127.0.0.1:9227');try{const p=b.contexts()[0].pages()[0];await p.waitForSelector('#native-export');const ids=await p.evaluate(()=>lsGet('quiz_questions',[]).map(q=>q.id));if(JSON.stringify(ids)!==JSON.stringify([11,12,13,21]))throw Error('Persistence mismatch');console.log('PASS: upgrade preserves isolated learning data');}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});"
 if($LASTEXITCODE -ne 0){throw 'Upgrade persistence failed'}
 $results.Add('覆盖安装并重启后，隔离资料中的题库保持一致')
 StopTestApp
 $exitCode=RunUninstaller
 if($exitCode -ne 0){throw "Uninstall failed: $exitCode"}
 for($i=0;$i -lt 50 -and (Test-Path -LiteralPath (Join-Path $install 'Uninstall.exe'));$i++){Start-Sleep -Milliseconds 200}
 if(Test-Path -LiteralPath $install){throw 'Uninstall left application files'}
 $results.Add('卸载成功，应用文件无残留，外置学习资料仍保留')
 $results | ConvertTo-Json | Set-Content 'build/package/native-package-results.json' -Encoding utf8
 $results
}catch {
 $_.ToString()+"`n"+$_.ScriptStackTrace | Set-Content 'build/package/native-package-error.txt' -Encoding utf8
 throw
}finally {
 StopTestApp
 $env:QUIZASSISTANT_TEST_PROFILE=$oldProfile;$env:AUDIT_CDP_ENDPOINT=$oldEndpoint
 $env:EDIT_CDP_ENDPOINT=$oldEditEndpoint
 foreach($key in $registry){
  if($null -eq $snapshots[$key]){if(Test-Path -LiteralPath $key){Remove-Item -LiteralPath $key -Recurse -Force}}
  else{New-Item -Path $key -Force | Out-Null;$r=Get-Item -LiteralPath $key;foreach($name in $r.GetValueNames()){Remove-ItemProperty -LiteralPath $key -Name $name};foreach($name in $snapshots[$key].Keys){$value,$kind=$snapshots[$key][$name];New-ItemProperty -LiteralPath $key -Name $name -Value $value -PropertyType $kind.ToString() -Force | Out-Null}}
 }
 foreach($link in $links){if($null -eq $linkBytes[$link]){if(Test-Path -LiteralPath $link){Remove-Item -LiteralPath $link -Force}}else{[IO.Directory]::CreateDirectory((Split-Path $link -Parent)) | Out-Null;[IO.File]::WriteAllBytes($link,$linkBytes[$link])}}
 if(!$menuExisted -and (Test-Path -LiteralPath $menu) -and !(Get-ChildItem -LiteralPath $menu)){Remove-Item -LiteralPath $menu}
 foreach($link in $links){if($null -ne $linkBytes[$link] -and [Convert]::ToBase64String([IO.File]::ReadAllBytes($link)) -ne [Convert]::ToBase64String($linkBytes[$link])){throw "Shortcut restoration mismatch: $link"}}
 Write-Output 'PASS: original integration registry and shortcuts restored'
}
