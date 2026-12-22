window.runCoreScenarios=function(){
 const results=[];const check=(value,name)=>{if(!value)throw Error(name);results.push(name);};
 const before=lsGet('quiz_questions',[]).length;
 switchTab('import');importQuestions=[
  {title:'验收单选',options:['甲','乙'],answer:'A',question_type:'single'},
  {title:'验收多选',options:['甲','乙','丙'],answer:'AB',question_type:'multi'},
  {title:'验收判断',answer:'正确',question_type:'judge'},
  {title:'验收填空',answer:'测试',question_type:'fill'},
  {title:'验收简答',answer:'测试',question_type:'short'}
 ];
 document.getElementById('importCatSelect').value='';document.getElementById('importCatNew').value='安装包验收';doImport();
 const cat=lsGet('quiz_categories',[]).find(c=>c.name==='安装包验收');
 check(cat&&lsGet('quiz_questions',[]).length===before+5,'五种题型导入');
 function start(mode){resetQuiz();switchTab('quiz');document.getElementById('quizMode').value=mode;document.getElementById('quizCategory').value=cat.id;onQuizModeChange();for(const t of ['Single','Multi','Judge','Fill','Short'])document.getElementById('type'+t+'Count').value=1;startQuiz();}
 for(const mode of ['sequential','random','exam']){
  start(mode);check(quizState.active&&quizState.questions.length===5,mode+'分题型数量');
  check((document.getElementById('quizTimer').style.display!=='none')===(mode==='exam'),mode+'计时规则');
  for(let i=0;i<5;i++){
   const q=quizState.questions[quizState.currentIndex];
   if(q.question_type==='multi')document.querySelectorAll('.quiz-multi-cb').forEach(c=>c.checked=q.answer.includes(c.value));
   else if(q.question_type==='fill'||q.question_type==='short')document.getElementById('quizTextInput').value=q.answer;
   else selectQuizAnswer(q.answer);
   submitQuizAnswer();check(quizState.results[q.id].correct,mode+'/'+q.question_type+'判定');nextQuestion();
  }
  check(lsGet('quiz_records',[]).slice(-1)[0].score===100,mode+'统计记录');
 }
 start('sequential');const q=quizState.questions[0];selectQuizAnswer('Z');submitQuizAnswer();
 check(lsGet('quiz_wrong',[]).some(w=>w.question_id===q.id),'错题自动收集');
 nextQuestion();saveQuizAndExit();const key='quiz_saved_'+cat.id;
 check(lsGet(key,null).currentIndex===1,'进度保存');resumeSavedQuiz(key,cat.id);check(quizState.currentIndex===1&&quizState.wrongCount===1,'进度恢复');saveQuizAndExit();
 start('wrong_only');check(quizState.questions.length===1,'错题重做筛选');saveQuizAndExit();
 switchTab('wrong');check(document.getElementById('tab-wrong').innerText.includes('验收单选'),'错题展示');
 switchTab('stats');check(document.querySelectorAll('canvas').length>0,'本地统计图表');
 lsSet('wrong_mastered',[q.id]);const backup=QuizBackup.exportData(localStorage);check(!backup.entries.quiz_ai_config&&backup.entries.wrong_mastered,'完整备份且不含密钥');
 const previous=localStorage.getItem('quiz_questions');try{QuizBackup.restoreData(localStorage,{format:'bad'});}catch(e){}check(localStorage.getItem('quiz_questions')===previous,'坏备份不覆盖');
 lsSet('quiz_questions',[]);QuizBackup.restoreData(localStorage,backup);check(lsGet('quiz_questions',[]).length===before+5,'备份恢复');
 switchTab('dashboard');return results;
};
