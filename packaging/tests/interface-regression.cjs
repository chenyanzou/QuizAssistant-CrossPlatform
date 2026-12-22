const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'D:/markdown编辑开发/node_modules/playwright');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../build/package/web');
const out=path.resolve(__dirname,'../../build/competition-work');
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const server=http.createServer((req,res)=>{
  const file=path.resolve(root,decodeURIComponent(req.url.split('?')[0]).replace(/^\//,'')||'index.html');
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  try{res.setHeader('Content-Type',/\.(js|cjs|mjs)$/.test(file)?'application/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}
 }).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));
 const browser=await chromium.launch({headless:true,channel:'chrome'}),results=[],errors=[],failedAssets=[];
 try{
  const page=await browser.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)failedAssets.push(r.url());});
  for(const width of [1440,390,320]){
   await page.setViewportSize({width,height:width===1440?1000:844});
   await page.goto('http://127.0.0.1:'+server.address().port);
   await page.evaluate(()=>localStorage.clear());await page.reload();
   for(const tab of ['dashboard','bank','import','quiz','wrong','ai','stats']){
    await page.locator('#mainTabs [data-tab="'+tab+'"]').click();
    await page.waitForTimeout(180);
    assert.equal(await page.locator('#tab-'+tab).isVisible(),true);
    if(tab==='wrong'){
     const empty=page.locator('#wrongTableBody > tr > td[colspan="8"] .empty-state');
     assert.equal(await empty.count(),1,'empty wrong book must span all table columns');
     assert.ok(await empty.evaluate(e=>e.getBoundingClientRect().width>250),'empty text must not collapse into one column');
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,`${tab} overflows at ${width}px`);
    await page.screenshot({path:path.join(out,`interface-${tab}-${width}.png`),fullPage:true});
    results.push(`${width}px ${tab}: actual navigation and no page overflow`);
   }
   await page.locator('#mainTabs [data-tab="dashboard"]').click();
   await page.locator('#mainTabs [data-tab="bank"]').click();
   await page.locator('#bankFilterSearch').fill('不存在的测试题目-UI');
   await page.locator('#bankFilterSearch').press('Enter');
   assert.equal(await page.locator('#bankTableBody > tr > td[colspan="6"] .empty-state').count(),1);
   await page.screenshot({path:path.join(out,`interface-empty-bank-${width}.png`),fullPage:true});
   await page.locator('#mainTabs [data-tab="dashboard"]').click();
   await page.locator('.intro-actions button').last().click();
   assert.equal(await page.locator('#quizSetup').isVisible(),true);
   await page.locator('#mainTabs [data-tab="dashboard"]').click();
   await page.locator('.intro-actions button').first().click();
   assert.equal(await page.locator('#importFileInput').isVisible(),true);
   await page.locator('#mainTabs [data-tab="dashboard"]').click();
   await page.locator('.theme-settings summary').click();
   await page.locator('#bgUrlInput').fill('data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/%3E');
   await page.locator('#themeCard').getByRole('button',{name:'应用',exact:true}).click();
   assert.equal(await page.evaluate(()=>document.body.classList.contains('custom-bg')),true);
   await page.reload();
   assert.equal(await page.evaluate(()=>document.body.classList.contains('custom-bg')),true);
   await page.locator('.theme-settings summary').click();
   await page.getByRole('button',{name:'恢复默认',exact:true}).click();
   assert.equal(await page.evaluate(()=>document.body.classList.contains('custom-bg')),false);
   results.push(`${width}px: intro actions, background persistence and reset`);
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('.btn')).transitionDuration),'1e-05s');
  results.push('reduced motion honored');
  assert.deepEqual(errors,[]);assert.deepEqual(failedAssets,[]);
  results.push('no unhandled JavaScript errors or missing resources');
  fs.writeFileSync(path.join(out,'interface-results.json'),JSON.stringify({results,errors,failedAssets},null,2));
  console.log(JSON.stringify({passed:results.length,results},null,2));
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
