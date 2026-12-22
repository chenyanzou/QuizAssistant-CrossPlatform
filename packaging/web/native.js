(function(){
 const pending=new Map();let sequence=0;
 window.quizNativeResult=function(id,result){const p=pending.get(id);if(p){pending.delete(id);clearTimeout(p.timer);result.error?p.reject(Error(result.error)):p.resolve(result);}};
 function nativeCall(action,payload){return new Promise((resolve,reject)=>{
  const id=String(++sequence),timer=action==='save'?null:setTimeout(()=>{pending.delete(id);reject(Error('原生请求超时'));},95000);
  pending.set(id,{resolve,reject,timer});
  const message=JSON.stringify({id,action,payload});
  try {
   if(window.chrome&&chrome.webview)chrome.webview.postMessage(message);
   else if(window.QuizNative)QuizNative.postMessage(message);
   else throw Error('当前环境不支持原生接口');
  }catch(e){clearTimeout(timer);pending.delete(id);reject(e);}
 });}
 window.quizSaveFile=(name,text)=>nativeCall('save',{name,text});
 if(window.chrome&&chrome.webview)chrome.webview.addEventListener('message',e=>quizNativeResult(e.data.id,e.data.result));
 const originalFetch=window.fetch;
 window.fetch=async function(url,options){
  if(options&&options.method==='POST'&&String(url).endsWith('/chat/completions')){
   const r=await nativeCall('ai',{url:String(url),body:options.body,authorization:new Headers(options.headers).get('Authorization')||''});
   return new Response(r.body,{status:r.status,headers:{'Content-Type':'application/json'}});
  }return originalFetch.apply(this,arguments);
 };
 document.addEventListener('DOMContentLoaded',()=>{
  const bar=document.createElement('div');bar.className='container py-2 d-flex gap-2 flex-wrap native-toolbar';
  bar.innerHTML='<span class="text-muted small align-self-center native-status">安装版 1.1.6 · 数据保存在本机</span><button id="native-export" class="btn btn-sm btn-outline-primary">备份学习数据</button><button id="native-restore" class="btn btn-sm btn-outline-secondary">恢复备份</button><input id="native-backup-file" type="file" accept=".json,application/json" hidden>';
  document.body.insertBefore(bar,document.body.firstChild);
  document.getElementById('native-export').onclick=async()=>{try{const text=JSON.stringify(QuizBackup.exportData(localStorage),null,2);const r=await nativeCall('save',{name:'刷题助手备份-'+new Date().toISOString().slice(0,10)+'.json',text});if(!r.cancelled)showToast('备份已保存（不包含 API 密钥）');}catch(e){showToast(e.message,'error');}};
  const input=document.getElementById('native-backup-file');
  document.getElementById('native-restore').onclick=()=>input.click();
  input.onchange=async()=>{if(!input.files.length)return;try{const b=JSON.parse(await input.files[0].text());QuizBackup.validate(b);if(!confirm('恢复将替换本机题库、收藏、错题、学习进度和背景设置。旧备份中没有的收藏、虚化和透明度设置会被清空。是否继续？'))return;QuizBackup.restoreData(localStorage,b);location.reload();}catch(e){showToast('恢复失败：'+e.message,'error');}finally{input.value='';}};
 });
})();
