const {chromium}=require('D:/markdown编辑开发/node_modules/playwright');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),results=[];
(async()=>{
 const server=http.createServer((req,res)=>{const name=req.url==='/'?'index.html':decodeURIComponent(req.url.split('?')[0]).slice(1);const file=path.resolve(root,'build/package/web',name);if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}try{res.setHeader('Content-Type',name.endsWith('.css')?'text/css':/\.(js|cjs|mjs)$/.test(name)?'application/javascript':/\.(bcmap|ttf|pfb)$/.test(name)?'application/octet-stream':'text/html');res.end(fs.readFileSync(file));}catch(e){res.writeHead(404).end();}}).listen(18767,'127.0.0.1');
 let browser;
 try{
  browser=await chromium.launch({headless:true,channel:'chrome'});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:18767');await page.evaluate(()=>{switchTab('import');lsSet('quiz_ai_config',{base_url:'http://test/v1',model:'test-model'});window.aiCalls=[];window.aiMode='success';window.aiChat=async(system,user,opts)=>{aiCalls.push({system,user,opts});if(aiMode==='error')throw Error('模拟模型拒绝');if(aiMode==='invalid')return '{invalid';if(Array.isArray(user))return 'RAM stores running programs and data. CPU executes instructions.';return JSON.stringify([{title:'用于存储运行程序的部件？',options:['A. 内存','B、硬盘','C. CPU'],answer:'内存'}]);};});
  await page.locator('#documentFile').setInputFiles(path.join(root,'build/package/fixtures/learning.docx'));
  await page.waitForFunction(()=>document.getElementById('documentText').value.includes('运行中程序与数据'));
  results.push('DOCX 正文及表格文字提取');
  assert.equal(await page.locator('#documentCount').count(),0);await page.locator('#documentGenerate').click();
  await page.waitForFunction(()=>!document.getElementById('documentOutputPanel').hidden);
  const output=JSON.parse(await page.locator('#documentOutput').inputValue());assert.deepEqual(output[0].options,['内存','硬盘','CPU']);assert.equal(output[0].answer,'A');assert.equal(await page.evaluate(()=>importQuestions.length),1);
  assert.equal(await page.evaluate(()=>aiCalls[0].opts.strict),true);results.push('已接入模型转换、纯文本选项校验及预览');
  const request=await page.evaluate(()=>aiCalls[0]);assert.match(request.user,/自动识别/);assert.ok(!/严格生成 \d+/.test(request.user));
  results.push('默认自动识别题数，无固定题数输入及请求限制');
  await page.evaluate(()=>document.getElementById('importCatNew').value='AI 测试');await page.locator('#importBtn').click();assert.equal(await page.evaluate(()=>lsGet('quiz_questions',[]).filter(q=>q.source==='import').length),1);results.push('生成题库实际导入');
  // Intercept only the native save boundary; verify the real export bytes and name.
  await page.evaluate(()=>{window.quizSaveFile=async(name,text)=>{window.savedJSON={name,text};return {saved:true};};});await page.locator('#documentDownload').click();
  assert.deepEqual(JSON.parse(await page.evaluate(()=>savedJSON.text)),output);assert.match(await page.evaluate(()=>savedJSON.name),/\.json$/);results.push('JSON 导出内容及原生保存接口');
  await page.locator('#documentFile').setInputFiles(path.join(root,'build/package/fixtures/text.pdf'));
  await page.waitForFunction(()=>document.getElementById('documentText').value.includes('CPU executes'));
  assert.equal(await page.locator('#documentPageEnd').inputValue(),'2');results.push('实际文字 PDF 提取及 PDF Worker 加载');
  await page.locator('#documentPageStart').fill('2');await page.locator('#documentReadRange').click();
  await page.waitForFunction(()=>document.getElementById('documentText').value.includes('Disk stores'));
  assert.ok(!(await page.locator('#documentText').inputValue()).includes('RAM stores'));results.push('PDF 页码范围选择');
  await page.evaluate(()=>{window.originalAiChat=aiChat;window.aiChat=async(system,user,opts)=>{aiCalls.push({system,user,opts});return JSON.stringify([{title:'第一题',options:['甲','乙'],answer:'A'},{title:'第二题：简答',options:[],answer:'说明'},{title:'第三题',options:['对','错'],answer:'对'}]);};});
  await page.locator('#documentGenerate').click();await page.waitForFunction(()=>!document.getElementById('documentOutputPanel').hidden);
  assert.equal(await page.evaluate(()=>importQuestions.length),3);assert.match(await page.locator('#documentStatus').textContent(),/识别并校验 3 题/);
  assert.deepEqual(JSON.parse(await page.locator('#documentOutput').inputValue())[1],{title:'第二题：简答',options:[],answer:'说明'});
  results.push('自动接收变化后的实际题数并保留主观题');
  await page.evaluate(()=>{window.aiChat=originalAiChat;});
  await page.locator('#documentFile').setInputFiles(path.join(root,'build/package/fixtures/scan.pdf'));
  await page.waitForFunction(()=>document.getElementById('documentText').value.includes('需要 AI 图片识别'));
  await page.locator('#documentGenerate').click();await page.waitForFunction(()=>!document.getElementById('documentOutputPanel').hidden);
  const scan=await page.evaluate(()=>aiCalls.find(c=>Array.isArray(c.user)));assert.match(scan.user[1].image_url.url,/^data:image\/jpeg;base64,/);assert.ok(scan.user[1].image_url.url.length>1000);assert.ok(await page.evaluate(()=>aiCalls.at(-1).user.includes('CPU executes instructions')));results.push('扫描 PDF 实际渲染、图片识别请求及转题串联（模拟模型响应）');
  for(const mode of ['invalid','error']){
   await page.evaluate(m=>aiMode=m,mode);await page.locator('#documentGenerate').click();await page.waitForFunction(()=>document.getElementById('documentStatus').textContent.startsWith('转换失败'));
   assert.equal(await page.evaluate(()=>importQuestions.length),0);assert.equal(await page.locator('#importBtn').isDisabled(),true);results.push(mode==='invalid'?'非法 AI JSON 阻止导入':'模型错误反馈且无残留题库');
  }
  await page.evaluate(()=>{aiMode='success';aiChat=async()=>{await new Promise(r=>setTimeout(r,300));return JSON.stringify([{title:'旧结果',options:['甲','乙'],answer:'A'}]);};});
  await page.locator('#documentFile').setInputFiles([]);await page.locator('#documentText').fill('直接粘贴资料');await page.locator('#documentGenerate').click();await page.locator('#documentCancel').click();await page.waitForTimeout(500);
  assert.equal(await page.evaluate(()=>importQuestions.length),0);results.push('取消后不写入过期生成结果');
  await page.evaluate(()=>{window.aiChat=async()=>JSON.stringify([{title:'<img src=x onerror="window.quizInjection=1">测试',options:['甲','<img src=x onerror="window.quizInjection=1">乙'],answer:'A'}]);});
  await page.locator('#documentGenerate').click();await page.waitForFunction(()=>!document.getElementById('documentOutputPanel').hidden);await page.locator('#importBtn').click();
  await page.evaluate(()=>{switchTab('bank');const q=lsGet('quiz_questions',[]).at(-1);viewQuestionDetail(q.id);});await page.waitForTimeout(100);
  assert.equal(await page.evaluate(()=>window.quizInjection),undefined);results.push('AI 题目中的 HTML 按纯文本显示');
  await page.evaluate(()=>{const modal=bootstrap.Modal.getInstance(document.getElementById('questionDetailModal'));if(modal)modal.hide();switchTab('import');});
  await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:'build/package/document-import-narrow.png',fullPage:true});results.push('移动宽度文档导入界面无横向溢出');
  assert.deepEqual(errors,[]);results.push('文档流程无 JavaScript 异常');
  fs.writeFileSync('build/package/document-test-results.json',JSON.stringify({passed:results.length,results,errors},null,2));console.log(JSON.stringify({passed:results.length,results},null,2));
 }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
