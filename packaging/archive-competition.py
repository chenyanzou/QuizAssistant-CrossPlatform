"""Copy verified packages and a private-data-free source snapshot for the contest."""
from pathlib import Path
import hashlib
import json
import shutil
import zipfile
import re

ROOT=Path(__file__).resolve().parent.parent
DEST=ROOT/'项目参赛'
WORK=ROOT/'build/competition-work'
PACKAGE=ROOT/'build/package'
VERSION='1.1.3'

def digest(path):
 with path.open('rb') as stream:
  return hashlib.file_digest(stream,'sha256').hexdigest()

def load(path):
 return json.loads(path.read_text(encoding='utf-8-sig'))

def copy(src,dest):
 dest.parent.mkdir(parents=True,exist_ok=True)
 shutil.copy2(src,dest)
 assert digest(src)==digest(dest),f'Copy hash mismatch: {src}'

def write_json(path,data):
 path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

assert not DEST.exists(),'Destination already exists; preserve it and choose another snapshot explicitly.'
ui=load(WORK/'interface-results.json')
assert not ui['errors'] and not ui['failedAssets']
native=load(PACKAGE/'native-package-results.json')
assert len(native)==6 and any('1.1.3' in s for s in native)
assert not (PACKAGE/'install-audit').exists(),'Isolated uninstall still has residual files'
assert len(load(PACKAGE/'windows-question-edit-results.json'))==4
assert all(x['passed'] for x in load(PACKAGE/'windows-question-edit-results.json'))
assert not load(PACKAGE/'windows-test-results.json')['errors']
assert load(PACKAGE/'windows-document-results.json')['passed']==9
assert load(PACKAGE/'audit-results.json')['failed']==0
assert (PACKAGE/'native-package-results.json').stat().st_mtime > (ROOT/'index.html').stat().st_mtime
for line in (ROOT/'release/SHA256SUMS.txt').read_text(encoding='utf-8-sig').splitlines():
 expected,name=line.split(maxsplit=1)
 assert digest(ROOT/'release'/name.strip())==expected

android=sorted((ROOT/'release').glob('QuizAssistant-*-android.apk'))
windows=sorted((ROOT/'release').glob('QuizAssistant-*-windows-x64-setup.exe'))
assert len(android)==len(windows)==5
versions=lambda files:{re.search(r'QuizAssistant-([\d.]+)-',p.name).group(1) for p in files}
assert versions(android)==versions(windows)=={'1.0.0','1.1.0','1.1.1','1.1.2','1.1.3'}

for files,folder in [(android,'安卓软件迭代'),(windows,'windows软件迭代')]:
 for file in files:copy(file,DEST/folder/file.name)
 (DEST/folder/'版本说明.md').write_text(
  '# 安装包版本\n\n归档项目中现存的全部五个正式版本：1.0.0、1.1.0、1.1.1、1.1.2、1.1.3。'
  '日常安装请选择 1.1.3。原始安装包仍保留在项目 release 目录。\n\n'
  '升级前先备份学习数据；保持覆盖安装。安卓包已做签名与资源检查，未做真机运行验收。'
  '历史版本本次只核对复制哈希，没有逐版重新运行。\n',encoding='utf-8')

code=DEST/'代码包'
snapshot=code/'软件源码_1.1.3_20261019'
source=[]
for name in ['index.html','README.md','CMakeLists.txt','.gitignore','.gitattributes','.nojekyll']:
 source.append(ROOT/name)
for pattern in ['*.cpp','*.hpp']:
 source.extend(ROOT.glob(pattern))
for directory in ['web','packaging','lib','docs','.github','release/licenses']:
 source.extend(p for p in (ROOT/directory).rglob('*') if p.is_file())
source.append(ROOT/'data/sample_questions.json')
source.extend((ROOT/'release').glob('*.md'))
source.append(ROOT/'release/SHA256SUMS.txt')
source=sorted(set(source))
for file in source:
 rel=file.relative_to(ROOT)
 assert not any(part in {'.git','build','signing','node_modules','tools'} for part in rel.parts)
 assert file.suffix.lower() not in {'.jks','.keystore','.db','.wal','.shm'}
 assert file.name not in {'password.txt','.env'}
 copy(file,snapshot/rel)
source_entries=[{'path':p.relative_to(ROOT).as_posix(),'bytes':p.stat().st_size,'sha256':digest(p)} for p in source]
write_json(code/'源码文件清单.json',source_entries)
(code/'说明.md').write_text(
 '# 软件代码备份\n\n'
 '软件源码_1.1.3_20261019 为可直接浏览的当前工作区快照，ZIP 为同内容压缩备份。'
 '包含当时尚未提交的有效修改；不通过 Git HEAD 替代工作区。\n\n'
 '范围：共用前端、离线第三方资源、Windows/Android 容器、构建与测试脚本、旧 C++ 后端、'
 'C/C++ 源码依赖、示例 JSON、构建说明与许可证。排除私人数据库、学习记录、课程文档、'
 '构建缓存和 Android 私钥/密码，原文件保留原处。相同签名升级需安全恢复原密钥。\n\n'
 '核验：源码文件清单逐项记录路径、大小和 SHA256；ZIP 经 CRC、解压及逐文件哈希核对。'
 '截图和自动化结果位于“验证记录”，不含日常用户资料。\n',encoding='utf-8')
archive=code/(snapshot.name+'.zip')
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
 for file in sorted(snapshot.rglob('*')):
  if file.is_file():z.write(file,file.relative_to(code).as_posix())
extract=WORK/'source-extraction-verification'
assert not extract.exists(),'Extraction test directory already exists'
with zipfile.ZipFile(archive) as z:
 assert z.testzip() is None
 for info in z.infolist():
  target=(extract/info.filename).resolve()
  assert target.is_relative_to(extract.resolve()),'Unsafe ZIP path'
 z.extractall(extract)
for entry in source_entries:
 assert digest(extract/snapshot.name/entry['path'])==entry['sha256']
 assert digest(snapshot/entry['path'])==entry['sha256']

evidence=code/'验证记录'
logs=['unit-tests.txt','interface-regression.cjs.txt','question-edit-regression.cjs.txt',
      'quiz-regression.cjs.txt','audit-regression.cjs.txt','document-import.cjs.txt',
      'build-1.1.3.txt','native-install-1.1.3.txt','empty-state-before-fix.txt','native-first-failure.txt',
      'interface-results.json']
for name in logs:copy(WORK/name,evidence/name)
for name in ['windows-test-results.json','windows-document-results.json','windows-question-edit-results.json',
             'native-package-results.json','audit-results.json','document-test-results.json']:
 copy(PACKAGE/name,evidence/name)
for name in ['before-desktop.png','interface-dashboard-1440.png','interface-dashboard-390.png',
             'interface-dashboard-320.png','interface-wrong-390.png','interface-empty-bank-390.png']:
 copy(WORK/name,evidence/'界面截图'/name)
for name in ['bank-detail-390.png','quiz-edit-1280.png','quiz-edit-390.png']:
 copy(PACKAGE/name,evidence/'界面截图'/name)
for file in (WORK/'pdf').iterdir():
 if file.suffix in {'.pdf','.md'}:copy(file,DEST/file.name)
copy(ROOT/'release/1.1.3-界面优化与验证记录.md',DEST/'验证与归档说明.md')

files=sorted(p for p in DEST.rglob('*') if p.is_file())
entries=[{'path':p.relative_to(DEST).as_posix(),'bytes':p.stat().st_size,'sha256':digest(p)} for p in files]
write_json(DEST/'归档文件清单.json',{'executed_on':'2026-10-19','android_versions':5,'windows_versions':5,
 'source_files':len(source_entries),'zip_crc_and_extraction':'passed','files':entries})
(DEST/'SHA256SUMS.txt').write_text(''.join(f"{e['sha256']}  {e['path']}\n" for e in entries),encoding='utf-8')
for entry in entries:
 assert digest(DEST/entry['path'])==entry['sha256']
print(json.dumps({'destination':str(DEST),'android':len(android),'windows':len(windows),
 'source_files':len(source),'archived_payload_files':len(entries),'zip_extraction':'passed',
 'all_copy_hashes':'passed'},ensure_ascii=False,indent=2))
