const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'D:/markdown编辑开发/node_modules/playwright');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../build/package/web');
(async()=>{
 const server=http.createServer((req,res)=>{
  const file=path.resolve(root,decodeURIComponent(req.url.split('?')[0]).replace(/^\//,'')||'index.html');
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  try{res.setHeader('Content-Type',/\.(js|cjs|mjs)$/.test(file)?'application/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}
 }).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));
 const endpoint=process.env.EDIT_CDP_ENDPOINT;
 const browser=endpoint?await chromium.connectOverCDP(endpoint):await chromium.launch({headless:true,channel:'chrome'});
 const results=[];let failed=0;
 try{
  for(const width of [1280,390]){
   for(const scenario of ['quiz','bank']){
    const page=endpoint?browser.contexts()[0].pages()[0]:await browser.newPage(),errors=[];
    const onError=e=>errors.push(e.message);page.on('pageerror',onError);
    try{
     await page.setViewportSize({width,height:844});
     if(endpoint)await page.reload();else await page.goto('http://127.0.0.1:'+server.address().port);
     await page.evaluate(()=>{
      localStorage.clear();lsSet('quiz_categories',[{id:1,name:'测试 <分类>'}]);
      lsSet('quiz_questions',[{id:11,category_id:1,question_type:'single',content:'原题',options:['甲','乙'],answer:'A',difficulty:2}]);refreshCategories();
     });
     if(scenario==='quiz'){
      await page.evaluate(()=>{switchTab('quiz');document.getElementById('quizCategory').value='1';onQuizModeChange();for(const k in getTypeCountInputs())getTypeCountInputs()[k].el.value=k==='single'?1:0;startQuiz();});
      await page.getByRole('button',{name:'修改此题',exact:true}).click();
      assert.deepEqual(errors,[]);
      await page.locator('#qeContent_quiz').fill('修改后的练习题',{timeout:2000});
      assert.equal(await page.locator('#qeCategory_quiz option').textContent(),'测试 <分类>');
      await page.screenshot({path:path.resolve(root,'../quiz-edit-'+width+'.png')});
      await page.locator('#quizEditForm').getByRole('button',{name:'保存修改',exact:true}).click();
      assert.match(await page.locator('#quizQuestionArea').innerText(),/修改后的练习题/);
      assert.equal(await page.evaluate(()=>lsGet('quiz_questions',[])[0].content),'修改后的练习题');
      await page.getByRole('button',{name:'修改此题',exact:true}).click();
      await page.locator('#qeContent_quiz').fill('取消的修改');
      await page.locator('#quizEditForm').getByRole('button',{name:'取消',exact:true}).click();
      assert.equal(await page.evaluate(()=>lsGet('quiz_questions',[])[0].content),'修改后的练习题');
     }else{
      await page.evaluate(()=>switchTab('bank'));
      for(let i=0;i<3;i++){
       await page.locator('#bankTableBody button[title="查看"]').first().click();
       await page.waitForFunction(()=>document.getElementById('questionDetailModal').classList.contains('show'));
       await page.waitForTimeout(400);
       const hit=await page.locator('#detailEditBtn').evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));});
       assert.equal(hit,true,'详情按钮被遮罩挡住');
       if(i===0)await page.screenshot({path:path.resolve(root,'../bank-detail-'+width+'.png')});
       await page.locator('#detailEditBtn').click({timeout:2000});
       await page.locator('#qeContent').fill('题库修改 '+i,{timeout:2000});
       await page.locator('#questionEditModal').getByRole('button',{name:'保存',exact:true}).click();
       await page.waitForFunction(()=>!document.querySelector('.modal-backdrop')&&!document.body.classList.contains('modal-open'));
       assert.equal(await page.evaluate(()=>lsGet('quiz_questions',[])[0].content),'题库修改 '+i);
      }
      await page.locator('#bankTableBody button[title="编辑"]').first().click();
      await page.locator('#qeContent').fill('不保存');
      await page.locator('#questionEditModal').getByRole('button',{name:'取消',exact:true}).click();
      await page.waitForFunction(()=>!document.querySelector('.modal-backdrop'));
      assert.equal(await page.evaluate(()=>lsGet('quiz_questions',[])[0].content),'题库修改 2');
     }
     assert.deepEqual(errors,[]);
     results.push({scenario,width,passed:true});console.log('PASS',scenario,width);
    }catch(e){failed++;results.push({scenario,width,passed:false,error:e.message});console.error('FAIL',scenario,width,e.message);}
    finally{page.removeListener('pageerror',onError);if(!endpoint)await page.close();}
   }
  }
  fs.writeFileSync(path.resolve(root,endpoint?'../windows-question-edit-results.json':'../question-edit-results.json'),JSON.stringify(results,null,2));
 }finally{await browser.close();server.close();}
 if(failed)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
