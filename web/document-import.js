(function(){
 'use strict';
 // Legacy Android WebViews may lack this primitive required by PDF.js 4.
 if(!Promise.withResolvers)Promise.withResolvers=function(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
 const base=new URL('.',document.currentScript.src);
 const state={pdf:null,pages:[],revision:0,busy:false,result:null};
 const el=id=>document.getElementById(id);
 const status=(text,error)=>{el('documentStatus').textContent=text;el('documentStatus').className='small mb-2 '+(error?'text-danger':'text-muted');};
 function invalidate(){
  state.revision++;state.result=null;el('documentOutputPanel').hidden=true;
  importQuestions=[];el('importBtn').disabled=true;el('importPreviewCount').textContent='0';renderImportPreview([]);
 }
 function busy(value){state.busy=value;el('documentGenerate').disabled=value;el('documentCancel').hidden=!value;}
 function check(token){if(token!==state.revision)throw Error('本次转换已取消，资料已改变');}
 async function loadScript(url){
  if(window.mammoth)return;
  await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=url;s.onload=resolve;s.onerror=()=>{s.remove();reject(Error('Word 读取组件加载失败'));};document.head.appendChild(s);});
 }
 async function readRange(token){
  const pdf=state.pdf;if(!pdf)return;
  const start=Number(el('documentPageStart').value),end=Number(el('documentPageEnd').value);
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>pdf.numPages)throw Error('请输入 1 至 '+pdf.numPages+' 的有效页码范围');
  status('读取 PDF 第 '+start+'–'+end+' 页…');
  const pages=[];
  for(let n=start;n<=end;n++){
   check(token);const page=await pdf.getPage(n);const content=await page.getTextContent();
   const text=content.items.map(item=>item.str+(item.hasEOL?'\n':' ')).join('').trim();
   pages.push({number:n,text,scan:text.replace(/\s/g,'').length<30});page.cleanup();
  }
  check(token);state.pages=pages;
  el('documentText').value=pages.map(p=>'【第 '+p.number+' 页】\n'+(p.scan?'[需要 AI 图片识别]':p.text)).join('\n\n');
  const scans=pages.filter(p=>p.scan).length;
  status('已读取 '+pages.length+' 页；'+(scans?scans+' 页文字较少，将进行图片识别。':'文字可直接转换。')+' 可调整页码或修改资料预览。');
 }
 async function openFile(){
  invalidate();const token=state.revision,file=el('documentFile').files[0];
  if(state.pdf){await state.pdf.destroy();state.pdf=null;}state.pages=[];el('documentRange').hidden=true;el('documentText').value='';
  if(!file)return;
  try{
   if(file.size>50*1024*1024)throw Error('文档超过 50 MB，请拆分后导入');
   status('正在读取 '+file.name+'…');
   const buffer=await file.arrayBuffer();check(token);
   if(/\.docx$/i.test(file.name)){
    await loadScript(new URL('vendor/mammoth.browser.min.js',base));check(token);
    const result=await mammoth.extractRawText({arrayBuffer:buffer});check(token);
    if(!result.value.trim())throw Error('Word 未提取到文字；图片资料请另存为 PDF 后识别');
    el('documentText').value=result.value;status('已读取 Word 文字，请确认资料预览后转换。');
   }else if(/\.pdf$/i.test(file.name)){
    const pdfjs=await import(new URL('vendor/pdf.min.mjs',base).href);check(token);
    pdfjs.GlobalWorkerOptions.workerSrc=new URL('vendor/pdf.worker.min.mjs',base).href;
    const task=pdfjs.getDocument({data:new Uint8Array(buffer),isEvalSupported:false,cMapUrl:new URL('vendor/cmaps/',base).href,cMapPacked:true,standardFontDataUrl:new URL('vendor/standard_fonts/',base).href});
    task.onPassword=()=>{task.destroy();status('PDF 已加密，请先解除密码保护再导入',true);};
    const pdf=await task.promise;
    if(token!==state.revision){await pdf.destroy();return;}
    state.pdf=pdf;el('documentRange').hidden=false;
    for(const id of ['documentPageStart','documentPageEnd'])el(id).max=pdf.numPages;
    el('documentPageStart').value=1;el('documentPageEnd').value=Math.min(pdf.numPages,50);
    await readRange(token);
    if(pdf.numPages>50)status('PDF 共 '+pdf.numPages+' 页，已读取前 50 页。可调整页码范围后点「读取」。');
   }else throw Error('请选择 .docx 或 .pdf；旧版 .doc 请另存为 .docx');
  }catch(e){if(token===state.revision)status('读取失败：'+e.message,true);}
 }
 async function imageForPage(number,token){
  const page=await state.pdf.getPage(number);check(token);
  const original=page.getViewport({scale:1});const viewport=page.getViewport({scale:Math.min(2,1600/Math.max(original.width,original.height))});
  const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
  try{await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;check(token);return canvas.toDataURL('image/jpeg',0.88);}
  finally{canvas.width=canvas.height=0;page.cleanup();}
 }
 async function generate(){
  if(state.busy)return;
  invalidate();const token=state.revision;
  try{
   const prompt=el('documentPrompt').value.trim(),text=el('documentText').value.trim();
   if(!prompt)throw Error('转换提示词不能为空');
   if(!lsGet('quiz_ai_config',{}).base_url)throw Error('请先在 AI 设置中配置模型和 API 密钥');
   const scans=state.pages.filter(p=>p.scan);
   if(!text&&!scans.length)throw Error('请读取文档或粘贴学习资料 / 主题');
   if(scans.length>20)throw Error('一次最多识别 20 个扫描页面，请缩小页码范围');
   if(text.length>80000)throw Error('资料超过 8 万字，请缩小页码范围或拆分文档');
   busy(true);let material=text;
   for(let i=0;i<scans.length;i++){
    check(token);status('图片识别 '+(i+1)+' / '+scans.length+'（第 '+scans[i].number+' 页）…');
    const image=await imageForPage(scans[i].number,token);
    const transcription=await aiChat('你是文档文字识别助手。准确转写图片中的题目、选项、答案、表格和学习资料，保留顺序，不解题、不扩写；无法辨认处标记[无法辨认]。',[
     {type:'text',text:'请转写第 '+scans[i].number+' 页的全部可见文字。'},
     {type:'image_url',image_url:{url:image}}
    ],{strict:true,temperature:0.1,max_tokens:8192});check(token);
    if(!transcription.trim())throw Error('第 '+scans[i].number+' 页识别结果为空');
    material+='\n\n【第 '+scans[i].number+' 页图片识别结果】\n'+transcription;
   }
   if(material.length>80000)throw Error('识别后资料超过 8 万字，请缩小范围');
   status('正在自动识别题目并转换…');
   const output=await aiChat(prompt,'请自动识别以下资料中的题目数量，完整提取全部题目（包括选择、判断、填空和简答题），保留原顺序，不设固定题数，不为凑数删减或重复。若资料没有现成题目，则按知识点覆盖情况自动确定合理题数出题。直接输出 JSON 数组，不要 Markdown 代码围栏。选择题答案使用字母；无选项题用 options: [] 和文本答案。以资料为依据，无法确定的内容不要编造。\n\n'+material,{strict:true,temperature:0.2,max_tokens:8192});
   check(token);const questions=QuizAIImport.parse(output);
   const json=JSON.stringify(questions,null,2);state.result=json;
   el('documentOutput').value=json;el('documentOutputPanel').hidden=false;
   importQuestions=questions;el('importPreviewCount').textContent=questions.length;el('importBtn').disabled=false;renderImportPreview(questions);
   status('本次识别并校验 '+questions.length+' 题，已清理选项编号。请对照原文核对题目是否齐全及答案后选择分类导入，也可保存 JSON。');
  }catch(e){if(token===state.revision)status('转换失败：'+e.message,true);}
  finally{busy(false);}
 }
 document.addEventListener('DOMContentLoaded',()=>{
  el('documentPrompt').value=QuizAIImport.prompt;
  el('documentFile').onchange=openFile;
  el('documentReadRange').onclick=async()=>{invalidate();const token=state.revision;try{await readRange(token);}catch(e){if(token===state.revision)status(e.message,true);}};
  for(const id of ['documentText','documentPrompt','documentPageStart','documentPageEnd'])el(id).addEventListener('input',()=>{
   invalidate();if(id==='documentPageStart'||id==='documentPageEnd'){state.pages=[];el('documentText').value='';status('页码已改变，请点「读取」后转换。');}
  });
  el('importFileInput').addEventListener('change',()=>{state.revision++;state.result=null;el('documentOutputPanel').hidden=true;});
  el('documentGenerate').onclick=generate;
  el('documentCancel').onclick=()=>{invalidate();status('已取消，本次结果不会导入。正在发送的模型请求可能仍会计费。');};
  el('documentDownload').onclick=async()=>{
   if(!state.result)return;
   try{
    const name='AI题库-'+new Date().toISOString().slice(0,10)+'.json';
    if(window.quizSaveFile){const result=await quizSaveFile(name,state.result);if(!result.cancelled)status('JSON 文件已保存。');}
    else{const url=URL.createObjectURL(new Blob([state.result],{type:'application/json;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
   }catch(e){status('保存失败：'+e.message,true);}
  };
 });
})();
