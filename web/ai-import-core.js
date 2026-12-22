(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.QuizAIImport=api;})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const prompt=`你是一个专业的建题专家。请自动识别资料中的题目数量，按原顺序完整提取所有题目（包含主观题），保留原题和答案，不得为凑题数删减、扩写或重复题目。只有资料本身没有现成题目时，才根据知识点覆盖情况自行确定合理题数并出题。直接输出标准的 JSON 格式文件。

【严格约束规则】：
1. JSON 数据结构必须包含：title（题目）、options（选项数组）、answer（正确答案）。
2. **选项纯净度规则（极度重要）**：
   - options 数组中的每一项绝对不能包含任何字母前缀、数字序号或标点符号（如“A.”、“B.”、“A、”、“1.”等）。
   - 只输出选项的纯文本内容！因为目标题库系统在导入时会自动添加 A/B/C/D 前缀。如果生成前缀，会导致显示重复（例如出现“A. A. 选项”）。
3. answer 字段填写正确选项的字母代号（如 "A"）或对应文本，需与题库规范一致。
4. 输出内容必须是合法的 JSON 格式，不要包含任何额外的解释性文字或 Markdown 以外的杂质。

【JSON 结构示例】：
[
  {
    "title": "计算机中用于存储当前正在运行的程序和数据的部件是？",
    "options": ["内存（RAM）", "硬盘（HDD/SSD）", "中央处理器（CPU）", "显卡（GPU）"],
    "answer": "A"
  }
]

【请根据以下资料生成题目】：`;
 function cleanOption(value){
  let text=value.trim(),old;
  do{old=text;text=text.replace(/^(?:[（(][A-Z\d]{1,2}[）)]\s*|[A-Z][.．、:：)）]\s*|\d{1,2}[、:：)）]\s*|\d{1,2}[.．](?!\d)\s*)/i,'').trim();}while(text!==old);
  return text;
 }
 function parse(text,count){
  if(typeof text!=='string')throw Error('AI 未返回文本');
  text=text.trim().replace(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i,'$1').trim();
  let data;try{data=JSON.parse(text);}catch(e){throw Error('AI 返回的 JSON 不完整或格式不正确，请缩小页码范围或拆分资料后重试');}
  if(!Array.isArray(data)||!data.length)throw Error('AI 必须返回非空题目数组');
  if(count&&data.length!==count)throw Error('要求 '+count+' 题，AI 实际返回 '+data.length+' 题，请重试或调整题量');
  return data.map((q,i)=>{
   const error=m=>{throw Error('第 '+(i+1)+' 题：'+m);};
   if(!q||typeof q.title!=='string'||!q.title.trim())error('缺少题目 title');
   if(!Array.isArray(q.options)||q.options.length===1||q.options.length>26||q.options.some(v=>typeof v!=='string'))error('options 应为文本数组（选择题至少两个选项）');
   const options=q.options.map(cleanOption);
   if(options.some(v=>!v))error('选项不能为空');
   if(new Set(options).size!==options.length)error('存在重复选项');
   if(typeof q.answer!=='string'||!q.answer.trim())error('缺少正确答案 answer');
   let answer=q.answer.trim();
   if(options.length){
    const index=options.indexOf(cleanOption(answer));
    if(index>=0)answer=String.fromCharCode(65+index);
    else{
     const letters=answer.toUpperCase().replace(/[\s,，、]/g,'');
     if(!/^[A-Z]+$/.test(letters)||[...letters].some(v=>v.charCodeAt(0)-65>=options.length))error('答案与选项不匹配');
     answer=[...new Set(letters)].sort().join('');
    }
   }
   return {title:q.title.trim(),options,answer};
  });
 }
 return {prompt,cleanOption,parse};
});
