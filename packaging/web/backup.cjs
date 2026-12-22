(function(root) {
 'use strict';
 const allowed = k => ['quiz_categories','quiz_questions','quiz_wrong','quiz_records','quiz_tried','quiz_bg','quiz_bg_blur','quiz_nav_transparency','quiz_card_transparency','quiz_favorites','wrong_mastered'].includes(k) || /^quiz_saved_\d+$/.test(k);
 function collect(s) {const entries={};for(let i=0;i<s.length;i++){const k=s.key(i);if(allowed(k))entries[k]=s.getItem(k);}return entries;}
 function validate(b) {
  if(!b || b.format!=='quiz-assistant' || b.version!==1 || !b.entries || typeof b.entries!=='object' || Array.isArray(b.entries))throw Error('备份格式不正确');
  const data={};
  for(const [k,v] of Object.entries(b.entries)){if(!allowed(k)||typeof v!=='string')throw Error('备份包含不允许的字段');data[k]=JSON.parse(v);}
  const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  const integer=v=>Number.isSafeInteger(v)&&v>=0;
  const optional=(v,k,test)=>v[k]===undefined||test(v[k]);
  const strings=v=>Array.isArray(v)&&v.every(x=>typeof x==='string');
  const type=v=>['single','multi','judge','fill','short'].includes(v);
  const question=q=>object(q)&&integer(q.id)&&typeof q.content==='string'&&typeof q.answer==='string'&&optional(q,'category_id',integer)&&optional(q,'question_type',type)&&optional(q,'options',strings)&&['analysis','source','created_at'].every(k=>optional(q,k,v=>typeof v==='string'));
  const rows=(v,test)=>Array.isArray(v)&&v.every(test)&&new Set(v.map(x=>x.id)).size===v.length;
  if(!rows(data.quiz_categories,c=>object(c)&&integer(c.id)&&typeof c.name==='string'&&optional(c,'description',v=>typeof v==='string'))||!rows(data.quiz_questions,question))throw Error('题库数据不完整或 ID 重复');
  for(const [key,value] of Object.entries(data)) {
   let valid=true;
   if(key==='quiz_wrong')valid=rows(value,w=>question(w)&&integer(w.question_id)&&optional(w,'wrong_count',integer)&&optional(w,'user_answer',v=>typeof v==='string')&&optional(w,'category_name',v=>typeof v==='string')&&optional(w,'reviewed',v=>typeof v==='boolean'));
   if(key==='quiz_records')valid=rows(value,r=>object(r)&&integer(r.id)&&['total','correct','wrong'].every(k=>integer(r[k]))&&r.correct+r.wrong===r.total&&Number.isFinite(r.score)&&r.score>=0&&r.score<=100&&optional(r,'category_name',v=>typeof v==='string')&&optional(r,'mode',v=>typeof v==='string')&&optional(r,'created_at',v=>typeof v==='string'));
   if(key==='quiz_tried'||key==='wrong_mastered')valid=Array.isArray(value)&&value.every(integer);
   if(key==='quiz_bg')valid=value===null||typeof value==='string';
   if(key==='quiz_bg_blur')valid=integer(value)&&value<=20;
   if(key==='quiz_nav_transparency'||key==='quiz_card_transparency')valid=integer(value)&&value<=100;
   if(key==='quiz_favorites'){
    const ids=new Set(data.quiz_questions.map(q=>q.id));
    valid=Array.isArray(value)&&value.length===new Set(value).size&&value.every(id=>ids.has(id));
   }
   if(/^quiz_saved_/.test(key)&&value!==null) {
    valid=object(value)&&rows(value.questions,question)&&value.questions.length>0&&integer(value.currentIndex)&&value.currentIndex<value.questions.length;
    if(valid)valid=['correctCount','wrongCount','categoryId','timeLimit','timeLeft'].every(k=>optional(value,k,integer))&&optional(value,'deadline',v=>v===null||(Number.isFinite(v)&&v>0))&&optional(value,'mode',v=>['sequential','random','exam','wrong_only'].includes(v))&&optional(value,'savedAt',v=>typeof v==='string');
    if(valid)valid=optional(value,'answers',v=>object(v)&&Object.values(v).every(x=>typeof x==='string'))&&optional(value,'submitted',v=>object(v)&&Object.values(v).every(x=>typeof x==='boolean'))&&optional(value,'results',v=>object(v)&&Object.values(v).every(x=>object(x)&&typeof x.correct==='boolean'&&optional(x,'correct_answer',v=>typeof v==='string')&&optional(x,'analysis',v=>typeof v==='string')));
   }
   if(!valid)throw Error('备份字段不正确：'+key);
  }
  return b.entries;
 }
 function exportData(s){return {format:'quiz-assistant',version:1,createdAt:new Date().toISOString(),entries:collect(s)};}
 function restoreData(s,b) {
  const next=validate(b),previous=collect(s);
  const clear=()=>Object.keys(collect(s)).forEach(k=>s.removeItem(k));
  try{clear();for(const [k,v] of Object.entries(next))s.setItem(k,v);}
  catch(e){clear();for(const [k,v] of Object.entries(previous))s.setItem(k,v);throw e;}
 }
 const api={exportData,restoreData,validate};
 if(typeof module!=='undefined')module.exports=api;else root.QuizBackup=api;
})(typeof window==='undefined'?globalThis:window);
