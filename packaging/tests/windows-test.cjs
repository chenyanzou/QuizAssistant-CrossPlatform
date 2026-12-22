const fs=require('node:fs'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'D:/markdown编辑开发/node_modules/playwright');
(async()=>{
 const requests=[];const server=http.createServer((req,res)=>{let body='';req.on('data',c=>body+=c);req.on('end',()=>{requests.push({url:req.url,auth:req.headers.authorization,body:JSON.parse(body)});res.writeHead(req.url.startsWith('/error')?401:200,{'Content-Type':'application/json'});res.end(JSON.stringify({choices:[{message:{content:'AI 原生网络验收成功'}}]}));});}).listen(18765,'127.0.0.1');
 let browser,original;
 try{
  browser=await chromium.connectOverCDP('http://127.0.0.1:9227');const page=browser.contexts()[0].pages()[0];const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.reload();await page.waitForSelector('#native-export');
  original=await page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(k=>[k,localStorage.getItem(k)])));
  fs.writeFileSync('build/package/windows-original-data.json',JSON.stringify(original));
  await page.addScriptTag({content:fs.readFileSync('packaging/tests/core-scenarios.js','utf8')});
  const results=await page.evaluate(()=>runCoreScenarios());
  const ai=await page.evaluate(async()=>{lsSet('quiz_ai_config',{base_url:'http://127.0.0.1:18765/v1',api_key:'test-only',model:'test-model'});return await aiChat('测试','测试');});assert.equal(ai,'AI 原生网络验收成功');results.push('原生 AI 请求无 CORS 依赖');
  assert.equal(requests[0].auth,'Bearer test-only');assert.equal(requests[0].body.model,'test-model');
  const failure=await page.evaluate(async()=>{lsSet('quiz_ai_config',{base_url:'http://127.0.0.1:18765/error',api_key:'test-only'});return await aiChat('测试','测试');});assert.match(failure,/401/);results.push('AI HTTP 错误反馈');
  await browser.contexts()[0].setOffline(true);await page.reload();await page.waitForSelector('#native-export');assert.ok(await page.evaluate(()=>lsGet('quiz_questions',[]).length===85));results.push('断网重载与持久化');
  await page.screenshot({path:'build/package/windows-verified.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'build/package/narrow-verified.png',fullPage:true});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));results.push('390px 无横向溢出');
  assert.deepEqual(errors,[]);results.push('运行期间无 JavaScript 异常');
  await browser.contexts()[0].setOffline(false);await page.setViewportSize({width:1184,height:811});
  fs.writeFileSync('build/package/windows-test-results.json',JSON.stringify({results,errors},null,2));console.log(JSON.stringify({passed:results.length,results},null,2));
 } finally {if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
