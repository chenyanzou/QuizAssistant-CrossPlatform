const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'D:/markdown编辑开发/node_modules/playwright');
let browser;
before(async()=>{browser=await chromium.launch({channel:'chrome'})});
after(async()=>{await browser?.close()});
async function open(t,width=390){
 const page=await browser.newPage({viewport:{width,height:850}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 t.after(async()=>{await page.close();assert.deepEqual(errors,[])});
 page.setDefaultTimeout(3000);
 await page.goto(pathToFileURL(path.resolve(process.env.QUIZ_PAGE||'离线预览.html')).href);
 await page.evaluate(()=>{
  lsSet('quiz_categories',[{id:1,name:'英语'},{id:2,name:'数学 & 逻辑'}]);
  lsSet('quiz_questions',[
   {id:11,category_id:1,question_type:'single',content:'选择一个字母',options:['甲','乙'],answer:'A',analysis:'正确选项是甲'},
   {id:22,category_id:2,question_type:'fill',content:'1+1',answer:'2',options:[]},
   {id:23,category_id:2,question_type:'judge',content:'判断',answer:'对',options:["It's <b>对</b>",'错']}
  ]);
 });
 await page.reload();
 return page;
}
const tab=(p,name)=>p.locator('#mainTabs [data-tab="'+name+'"]').click();
test('switching away from a bank without single-choice restores the requested count',async t=>{
 const p=await open(t);
 await tab(p,'quiz');
 await p.selectOption('#quizCategory','2');
 assert.equal(await p.inputValue('#typeSingleCount'),'0');
 await p.selectOption('#quizCategory','1');
 assert.equal(await p.inputValue('#typeSingleCount'),'1');
});
test('reset after a category quiz preserves a saved all-bank session',async t=>{
 const p=await open(t);
 await tab(p,'quiz');
 await p.click('#startBtn');
 await p.click('[onclick="saveQuizAndExit()"]');
 await p.selectOption('#quizCategory','1');
 await p.click('#startBtn');
 await p.evaluate(()=>finishQuiz());
 await p.click('[onclick="resetQuiz()"]');
 assert.ok(await p.evaluate(()=>lsGet('quiz_saved_0',null)));
 assert.ok(await p.isVisible('#quizResumePanel'));
});
test('wrong-only filter updates availability without erasing a manual zero',async t=>{
 const p=await open(t);
 await p.evaluate(()=>{
  lsSet('quiz_wrong',[{question_id:11}]);
  lsSet('wrong_mastered',[11]);
 });
 await tab(p,'quiz');
 await p.fill('#typeFillCount','0');
 await p.selectOption('#quizMode','wrong_only');
 assert.equal(await p.inputValue('#typeSingleCount'),'1');
 await p.selectOption('#quizWrongSub','unmastered');
 assert.equal(await p.inputValue('#typeSingleCount'),'0');
 await p.selectOption('#quizMode','sequential');
 assert.equal(await p.inputValue('#typeSingleCount'),'1');
 assert.equal(await p.inputValue('#typeFillCount'),'0');
});
test('local wallpaper survives reload with preview and no data URL in the address field',async t=>{
 const p=await open(t);
 await p.click('.theme-settings summary');
 await p.setInputFiles('#bgFileInput','web/morning.svg');
 await p.waitForSelector('body.custom-bg');
 await p.reload();
 await p.click('.theme-settings summary');
 assert.ok(await p.isVisible('.wallpaper-preview'));
 assert.match(await p.evaluate(()=>getComputedStyle(document.body,'::before').backgroundImage),/data:image\/jpeg/);
 assert.equal(await p.inputValue('#bgUrlInput'),'');
});
test('judgment options containing punctuation display as text and select verbatim',async t=>{
 const p=await open(t);
 await tab(p,'quiz');await p.click('#startBtn');
 await p.evaluate(()=>jumpToQuestion(1));
 const option=p.locator('.quiz-option').first();
 assert.equal((await option.innerText()).trim(),"It's <b>对</b>");
 await option.click();
 assert.equal(await p.evaluate(()=>quizState.answers[23]),"It's <b>对</b>");
});
for(const width of [320,1440]){
 test('favorites follow question IDs across navigation, reload, edits and deletion at '+width,async t=>{
  const p=await open(t,width);
  await tab(p,'quiz');await p.click('#startBtn');
  await p.locator('.quiz-option').first().click();
  const star=p.locator('#quizFavorite');
  assert.equal(await star.count(),1);
  await star.click();
  assert.equal(await star.getAttribute('aria-pressed'),'true');
  assert.ok(await p.isChecked('input[name=quizOpt]:checked'));
  await p.click('[onclick="submitQuizAnswer()"]');
  assert.equal(await star.getAttribute('aria-pressed'),'true');
  await p.evaluate(()=>jumpToQuestion(2));
  assert.equal(await star.getAttribute('aria-pressed'),'false');
  await p.fill('#quizTextInput','草稿');
  await star.click();await star.click();await star.click();
  assert.equal(await p.inputValue('#quizTextInput'),'草稿');
  await tab(p,'favorites');
  assert.equal(await p.locator('.favorite-group').count(),2);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.selectOption('#favoriteFilter','2');
  assert.equal(await p.locator('.favorite-group').count(),1);
  await p.click('.favorite-remove');
  await tab(p,'quiz');
  assert.equal(await star.getAttribute('aria-pressed'),'false');
  assert.equal(await p.inputValue('#quizTextInput'),'草稿');
  await star.click();
  await p.reload();await tab(p,'favorites');
  await p.selectOption('#favoriteFilter','1');
  await p.click('.favorite-title');
  assert.match(await p.innerText('#questionDetailBody'),/正确选项是甲/);
  await p.click('#detailEditBtn');
  await p.selectOption('#qeCategory','2');
  await p.fill('#qeContent','更新的题干');
  await p.click('[onclick="saveQuestion()"]');
  await p.waitForSelector('#questionEditModal',{state:'hidden'});
  assert.equal(await p.locator('.favorite-group').count(),1);
  assert.match(await p.innerText('#favoriteList'),/更新的题干/);
  assert.match(await p.innerText('#favoriteList'),/数学 & 逻辑/);
  p.on('dialog',d=>d.accept());
  await p.evaluate(()=>deleteQuestion(11));
  assert.deepEqual(await p.evaluate(()=>lsGet('quiz_favorites',[])),[22]);
  await p.click('.favorite-remove');
  assert.match(await p.innerText('#favoriteList'),/暂无收藏/);
 });
}
test('blur is applied only to the wallpaper, persists and resets',async t=>{
 const p=await open(t,320);
 await p.click('.theme-settings summary');
 await p.fill('#bgUrlInput','data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/%3E');
 await p.press('#bgUrlInput','Enter');
 const bg=()=>p.evaluate(()=>getComputedStyle(document.body,'::before').backgroundImage);
 assert.match(await bg(),/data:image/);
 const slider=p.locator('#bgBlur');
 await slider.press('Home');await slider.press('ArrowRight');
 const effect=()=>p.evaluate(()=>getComputedStyle(document.body,'::before').filter);
 assert.equal(await effect(),'blur(1px)');
 await slider.press('End');await p.reload();
 assert.equal(await effect(),'blur(20px)');
 assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector('.workspace')).filter),'none');
 await p.click('.theme-settings summary');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.click('[onclick="resetBg()"]');await p.reload();
 assert.equal(await bg(),'none');
 assert.equal(await slider.inputValue(),'0');
});

test('independent wallpaper transparency persists, keeps questions readable and resets',async t=>{
 const p=await open(t,320);
 await p.click('.theme-settings summary');
 await p.setInputFiles('#bgFileInput','web/morning.svg');
 await p.waitForSelector('body.custom-bg');
 const nav=p.getByRole('slider',{name:'顶部导航透明度'});
 const card=p.getByRole('slider',{name:'刷题卡透明度'});
 assert.equal(await nav.count(),1);
 assert.equal(await card.count(),1);
 const background=selector=>p.locator(selector).evaluate(el=>getComputedStyle(el).backgroundColor);
 await nav.press('Home');await card.press('End');
 assert.equal(await background('.main-nav'),'rgb(255, 255, 255)');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.reload();await tab(p,'quiz');await p.click('#startBtn');
 assert.match(await background('#quizActive .quiz-card'),/, 0\)$/);
 assert.match(await background('.workspace > .tab-content'),/, 0\)$/);
 assert.equal(await background('.main-nav'),'rgb(255, 255, 255)');
 assert.match(await p.innerText('#quizQuestionArea'),/选择一个字母/);
 await p.click('.quiz-option');
 await p.click('[onclick="submitQuizAnswer()"]');
 assert.match(await p.innerText('#quizQuestionArea .alert'),/正确选项是甲/);
 assert.ok(await p.locator('#quizQuestionArea').evaluate(el=>{
  for(let parent=el;parent;parent=parent.parentElement){
   if(getComputedStyle(parent).opacity!=='1'||getComputedStyle(parent).filter!=='none')return false;
  }
  return true;
 }));
 await tab(p,'dashboard');await p.click('.theme-settings summary');
 await nav.press('End');await card.press('Home');
 assert.match(await background('.main-nav'),/, 0\)$/);
 await tab(p,'quiz');
 assert.equal(await background('#quizActive .quiz-card'),'rgb(255, 255, 255)');
 await tab(p,'dashboard');await p.click('[onclick="resetBg()"]');
 await p.reload();
 assert.equal(await background('.main-nav'),'rgb(255, 255, 255)');
 assert.deepEqual(await p.evaluate(()=>['quiz_nav_transparency','quiz_card_transparency'].map(k=>localStorage.getItem(k))),[null,null]);
});
