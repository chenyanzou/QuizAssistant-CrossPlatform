$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent)
Add-Type -AssemblyName System.IO.Compression.FileSystem
$version=([xml](Get-Content -Raw -Encoding utf8 packaging/android/AndroidManifest.xml)).manifest.versionName
$apk=[IO.Compression.ZipFile]::OpenRead((Join-Path (Get-Location) "release\QuizAssistant-$version-android.apk"))
try {
 $names=$apk.Entries.FullName
 if($names -match '(?i)(\.jks$|\.keystore$|/signing/|password\.txt$)'){throw 'Signing files must not enter the APK'}
 foreach($name in @('AndroidManifest.xml','classes.dex','assets/web/index.html','assets/web/native.js','assets/web/backup.cjs','assets/web/bootstrap.min.css','assets/web/bootstrap.bundle.min.js','assets/web/chart.umd.min.js','assets/web/web/ai-import-core.js','assets/web/web/document-import.js','assets/web/web/vendor/pdf.min.mjs','assets/web/web/vendor/pdf.worker.min.mjs','assets/web/web/vendor/mammoth.browser.min.js','assets/web/web/vendor/cmaps/Adobe-GB1-UCS2.bcmap','assets/web/web/vendor/standard_fonts/LiberationSans-Regular.ttf','assets/licenses/PDFJS-LICENSE.txt','assets/licenses/Mammoth-LICENSE.txt')) {
  if($name -notin $names){throw "APK resource missing: $name"}
 }
 if($names.Where({$_.Contains('\')}).Count -gt 0){throw 'APK entries contain Windows separators'}
 $reader=New-Object IO.StreamReader($apk.GetEntry('assets/web/index.html').Open())
 try{$html=$reader.ReadToEnd()}finally{$reader.Dispose()}
 if($html -match '(src|href)="https?://'){throw 'APK depends on online page assets'}
 if($html -notmatch 'Content-Security-Policy'){throw 'APK missing resource policy'}
 $webRoot=[IO.Path]::GetFullPath((Join-Path (Get-Location) 'build/package/web'))
 $files=Get-ChildItem -LiteralPath $webRoot -File -Recurse
 $expectedNames=@()
 foreach($file in $files){
  $entryName='assets/web/'+[IO.Path]::GetRelativePath($webRoot,$file.FullName).Replace('\','/')
  $expectedNames+=$entryName
  $entry=$apk.GetEntry($entryName)
  if(!$entry){throw "APK missing current web file: $entryName"}
  $stream=$entry.Open();$sha=[Security.Cryptography.SHA256]::Create()
  try{$actual=[Convert]::ToHexString($sha.ComputeHash($stream));if($actual -ne (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash){throw "APK stale web asset: $entryName"}}finally{$stream.Dispose();$sha.Dispose()}
 }
 foreach($entryName in $names){if($entryName.StartsWith('assets/web/') -and !$entryName.EndsWith('/') -and $entryName -notin $expectedNames){throw "APK unexpected old asset: $entryName"}}
} finally {$apk.Dispose()}
foreach($line in Get-Content release/SHA256SUMS.txt) {
 $expected,$name=$line -split '\s+',2
 $actual=(Get-FileHash (Join-Path 'release' $name.Trim()) -Algorithm SHA256).Hash.ToLower()
 if($actual -ne $expected){throw "SHA256 mismatch: $name"}
}
Write-Output 'APK resource names, exact current web assets, offline assets, content policy and release SHA256: PASS'
