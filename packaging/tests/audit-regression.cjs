const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'D:/markdown编辑开发/node_modules/playwright');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../build/package/web');
(async()=>{
 const server=http.createServer((req,res)=>{
  const file=path.resolve(root,decodeURIComponent(req.url.split('?')[0]).replace(/^\//,'')||'index.html');
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  try{res.setHeader('Content-Type',/\.(js|cjs|mjs)$/.test(file)?'application/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(file));}catch(e){res.writeHead(404).end();}
 }).listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));
 let browser,failed=0;const results=[];
 try{
  browser=process.env.AUDIT_CDP_ENDPOINT?await chromium.connectOverCDP(process.env.AUDIT_CDP_ENDPOINT):await chromium.launch({headless:true,channel:'chrome'});
  const page=process.env.AUDIT_CDP_ENDPOINT?browser.contexts()[0].pages()[0]:await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  if(process.env.AUDIT_CDP_ENDPOINT)await page.reload();else await page.goto('http://127.0.0.1:'+server.address().port);
  async function run(name,fn){
   await page.evaluate(()=>{
    stopQuizTimer();localStorage.clear();quizState.active=false;
    lsSet('quiz_categories',[{id:1,name:'一'},{id:2,name:'二'}]);
    lsSet('quiz_questions',[11,12,13,21].map(id=>({id,category_id:id===21?2:1,question_type:'single',content:'题'+id,options:['甲','乙'],answer:'A'})));
    refreshCategories();window.confirm=()=>true;window.auditInjection=0;
    window.auditStart=(mode='sequential',count=3)=>{resetQuiz();switchTab('quiz');document.getElementById('quizCategory').value='1';document.getElementById('quizMode').value=mode;onQuizModeChange();for(const k in getTypeCountInputs())getTypeCountInputs()[k].el.value=k==='single'?count:0;startQuiz();};
   });
   try{await fn(page);results.push(name);console.log('PASS:',name);}catch(e){failed++;console.error('FAIL:',name,e.message);}
  }
  await run('题库和错题分类筛选在刷新后保留',async p=>{
   const r=await p.evaluate(()=>{switchTab('bank');document.getElementById('bankFilterCat').value='2';loadQuestionBank();lsSet('quiz_wrong',[{id:1,question_id:21,category_id:2,category_name:'二',content:'错题',question_type:'single',answer:'A',user_answer:'B',wrong_count:1}]);switchTab('wrong');document.getElementById('wrongFilterCat').value='2';loadWrongBook();return [document.getElementById('bankFilterCat').value,document.getElementById('bankTableBody').textContent,document.getElementById('wrongFilterCat').value];});
   assert.equal(r[0],'2');assert.ok(!r[1].includes('题11'));assert.equal(r[2],'2');
  });
  await run('删除分类仅删所选分类并清理旧进度',async p=>{
   const r=await p.evaluate(()=>{lsSet('quiz_saved_2',{questions:[lsGet('quiz_questions',[]).at(-1)],currentIndex:0});lsSet('quiz_saved_1',{questions:[lsGet('quiz_questions',[])[0]],currentIndex:0});lsSet('wrong_mastered',[21]);switchTab('bank');document.getElementById('bankFilterCat').value='2';loadQuestionBank();clearCategoryQuestions();return [lsGet('quiz_questions',[]).map(q=>q.id),lsGet('quiz_saved_2',null),!!lsGet('quiz_saved_1',null),lsGet('wrong_mastered',[])];});
   assert.deepEqual(r,[[11,12,13],null,true,[]]);
  });
  await run('清空后重启保留空题库，不恢复已删除题目',async p=>{
   await p.evaluate(()=>{lsSet('quiz_saved_1',{questions:lsGet('quiz_questions',[]),currentIndex:0});clearAllQuestions();autoPopulate();});
   await p.reload();assert.deepEqual(await p.evaluate(()=>[lsGet('quiz_questions',[]).length,lsGet('quiz_categories',[]).length,lsGet('quiz_saved_1',null)]),[0,0,null]);
  });
  await run('顺序模式按题库顺序选题',async p=>{
   const ids=await p.evaluate(()=>{const rand=Math.random;Math.random=()=>0;try{auditStart('sequential',2);return quizState.questions.map(q=>q.id);}finally{Math.random=rand;}});assert.deepEqual(ids,[11,12]);
  });
  await run('连续导入和错题结算 ID 唯一',async p=>{
   const r=await p.evaluate(()=>{const now=Date.now;Date.now=()=>1000;try{switchTab('import');document.getElementById('importCatSelect').value='1';document.getElementById('importCatNew').value='';for(let i=0;i<2;i++){importQuestions=[{title:'导入'+i,options:['甲','乙'],answer:'A'}];doImport();}const qs=lsGet('quiz_questions',[]);for(const q of qs)addToWrongBook(q,'B');return [qs.map(q=>q.id),lsGet('quiz_wrong',[]).map(w=>w.id)];}finally{Date.now=now;}});
   for(const ids of r)assert.equal(new Set(ids).size,ids.length);
  });
  await run('判断题同义答案和多选分隔符判定',async p=>{
   assert.deepEqual(await p.evaluate(()=>[checkAnswerLocal({question_type:'judge',answer:'正确'},'对'),checkAnswerLocal({question_type:'judge',answer:'false'},'错'),checkAnswerLocal({question_type:'multi',answer:'B、 A A'},'AB')]),[true,true,true]);
  });
  await run('错题答对标记掌握，再答错撤销掌握',async p=>{
   const r=await p.evaluate(()=>{auditStart('sequential',1);const q=quizState.questions[0];addToWrongBook(q,'B');gradeQuizQuestion(q,'A');const mastered=lsGet('wrong_mastered',[]).includes(q.id);addToWrongBook(q,'B');return [mastered,lsGet('wrong_mastered',[]).includes(q.id)];});assert.deepEqual(r,[true,false]);
  });
  await run('考试保存续做保留倒计时且按实际时间到期',async p=>{
   const r=await p.evaluate(()=>{auditStart('exam',1);quizState.timeLeft=20;quizState.deadline=Date.now()+20000;saveQuizAndExit();resumeSavedQuiz('quiz_saved_1',1);const first=[quizState.timeLimit,quizState.timeLeft,!!quizTimerInterval];saveQuizAndExit();const saved=lsGet('quiz_saved_1',null);saved.deadline=Date.now()-1000;lsSet('quiz_saved_1',saved);resumeSavedQuiz('quiz_saved_1',1);return [first,quizState.active,lsGet('quiz_records',[]).length];});assert.ok(r[0][0]>0);assert.ok(r[0][1]>0&&r[0][1]<=20);assert.equal(r[0][2],true);assert.equal(r[1],false);assert.equal(r[2],1);
  });
  await run('删掉已判分题后结算数量一致',async p=>{
   const r=await p.evaluate(()=>{auditStart();selectQuizAnswer('A');submitQuizAnswer();deleteQuizQuestion();finishQuiz();return lsGet('quiz_records',[]).at(-1);});assert.equal(r.correct+r.wrong,r.total);assert.equal(r.score,0);
  });
  await run('刷题中从题库删除题目不再参与当前结算',async p=>{
   const r=await p.evaluate(()=>{auditStart();selectQuizAnswer('A');submitQuizAnswer();switchTab('bank');deleteQuestion(11);switchTab('quiz');finishQuiz();return [quizState.questions.map(q=>q.id),lsGet('quiz_records',[]).at(-1),lsGet('quiz_wrong',[]).map(w=>w.question_id)];});assert.deepEqual(r[0],[12,13]);assert.equal(r[1].correct,0);assert.ok(!r[2].includes(11));
  });
  await run('分类、来源、属性及 AI 内容按纯文本呈现',async p=>{
   await p.evaluate(async()=>{const html='<img src=x onerror="window.auditInjection++">';lsSet('quiz_categories',[{id:1,name:html,description:html}]);const qs=lsGet('quiz_questions',[]);qs[0].source=html;qs[0].content='" onmouseover="window.auditInjection++';lsSet('quiz_questions',qs);switchTab('dashboard');switchTab('bank');viewQuestionDetail(11);showToast(html);lsSet('quiz_ai_config',{base_url:'http://mock/v1'});window.aiChat=async()=>html;loadAiQuestionSelect();document.getElementById('aiAnalyzeQuestion').value='11';await doAiAnalyze();});
   await p.waitForTimeout(100);assert.equal(await p.evaluate(()=>auditInjection),0);assert.equal(await p.locator('#aiAnalyzeResult img').count(),0);assert.equal(await p.locator('#wrongTableBody [onmouseover], #bankTableBody [onmouseover]').count(),0);
  });
  await run('AI检校迟到结果不应用到另一道题',async p=>{
   const r=await p.evaluate(async()=>{lsSet('quiz_ai_config',{base_url:'http://mock/v1'});auditStart();let resolve;window.aiChat=()=>new Promise(r=>resolve=r);const pending=doQuizAiCheck();nextQuestion();resolve('【AI答案】B\n【解析】第一题解析');await pending;saveAiAnswer();return quizState.questions[1].answer;});assert.equal(r,'A');
  });
  await run('AI 单行编号选项拆分后可正常刷题',async p=>{
   const r=await p.evaluate(()=>parseAiQuestion('题干：测试\n选项：A. 甲  B. 乙  C. 丙\n答案：B\n解析：测试','single'));assert.deepEqual(r.options,['甲','乙','丙']);
  });
  assert.deepEqual(errors,[]);results.push('无未处理脚本异常');
  fs.writeFileSync('build/package/audit-results.json',JSON.stringify({passed:results.length,failed,results,errors},null,2));
 }finally{if(browser)await browser.close();server.close();}if(failed)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
