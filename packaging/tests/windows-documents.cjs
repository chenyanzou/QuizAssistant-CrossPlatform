const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'D:/markdown编辑开发/node_modules/playwright');
(async()=>{
 const requests=[],results=[];let mode='success';
 const data=[{title:'运行的程序存储在哪？',options:['A. 内存','B、硬盘'],answer:'A'}];
 const server=http.createServer((req,res)=>{let body='';req.on('data',c=>body+=c);req.on('end',()=>{
  const payload=JSON.parse(body);requests.push(payload);
  res.writeHead(mode==='http'?401:200,{'Content-Type':'application/json'});
  const image=Array.isArray(payload.messages[1].content);
  res.end(JSON.stringify({choices:[{finish_reason:mode==='length'?'length':'stop',message:{content:mode==='invalid'?'JSON格式错误':image?'RAM stores currently running programs and data.':JSON.stringify(data)}}]}));
 });}).listen(18768,'127.0.0.1');
 let browser;
 try{
  browser=await chromium.connectOverCDP('http://127.0.0.1:9227');const page=browser.contexts()[0].pages()[0];const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.reload();await page.waitForSelector('#native-export');
  await page.evaluate(()=>{switchTab('import');lsSet('quiz_ai_config',{base_url:'http://127.0.0.1:18768/v1',api_key:'test-only',model:'test-vision-model'});});
  assert.equal(await page.locator('#documentCount').count(),0);
  for(const [file,text] of [['learning.docx','运行中程序与数据'],['text.pdf','CPU executes'],['scan.pdf','需要 AI 图片识别']]){
   await page.locator('#documentFile').setInputFiles(path.resolve('build/package/fixtures/'+file));
   await page.waitForFunction(t=>document.getElementById('documentText').value.includes(t),text);
   await page.locator('#documentGenerate').click();await page.waitForFunction(()=>!document.getElementById('documentOutputPanel').hidden);
   assert.equal(JSON.parse(await page.locator('#documentOutput').inputValue())[0].options[0],'内存');results.push('安装后的 Windows：'+file+' 读取与原生 AI 转题');
  }
  assert.ok(requests.some(r=>Array.isArray(r.messages[1].content)&&r.messages[1].content[1].image_url.url.startsWith('data:image/jpeg;base64,')));
  assert.ok(requests.some(r=>r.messages[0].content.includes('选项纯净度规则')&&r.max_tokens===8192));results.push('真实原生 HTTP 请求包含用户提示词、模型、题量及扫描页图片');
  for(const failure of ['length','invalid','http']){
   mode=failure;await page.locator('#documentGenerate').click();await page.waitForFunction(()=>document.getElementById('documentStatus').textContent.startsWith('转换失败'));
   const feedback=await page.locator('#documentStatus').textContent();assert.match(feedback,failure==='length'?/截断/:failure==='http'?/401/:/JSON/);assert.equal(await page.locator('#importBtn').isDisabled(),true);results.push('安装版错误保护：'+failure);
  }
  assert.deepEqual(errors,[]);results.push('原生安装版文档功能无脚本异常');
  mode='success';await page.locator('#documentGenerate').click();await page.waitForFunction(()=>!document.getElementById('documentOutputPanel').hidden);
  await page.setViewportSize({width:1184,height:811});await page.screenshot({path:'build/package/windows-document-import.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:'build/package/windows-document-narrow.png',fullPage:true});results.push('Windows 安装版文档页面 390px 布局');
  fs.writeFileSync('build/package/windows-document-results.json',JSON.stringify({passed:results.length,results,errors},null,2));console.log(JSON.stringify({passed:results.length,results},null,2));
 }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
