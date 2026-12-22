const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function bridge(send){
 const timers=new Map();let id=0;const messages=[];
 const window={fetch:async()=>({ok:true}),QuizNative:{postMessage(raw){const m=JSON.parse(raw);messages.push(m);if(send)send(m);}}};
 const context={window,QuizNative:window.QuizNative,document:{addEventListener(){}},Map,Promise,Error,JSON,Headers,Response,setTimeout(fn){timers.set(++id,fn);return id;},clearTimeout(id){timers.delete(id);}};
 vm.createContext(context);vm.runInContext(fs.readFileSync('packaging/web/native.js','utf8'),context);
 return {window,messages,timers,context};
}
test('save dialog can stay open beyond the AI timeout',async()=>{
 const b=bridge();const pending=b.window.quizSaveFile('a.json','{}');assert.equal(b.timers.size,0);
 b.window.quizNativeResult(b.messages[0].id,{saved:true});assert.equal((await pending).saved,true);
});
test('native transport exception rejects and clears timer',async()=>{
 const b=bridge(()=>{throw Error('transport');});await assert.rejects(b.window.quizSaveFile('a.json','{}'),/transport/);assert.equal(b.timers.size,0);
});
test('fetch supports Headers object and Response text',async()=>{
 const b=bridge();const pending=b.window.fetch('http://mock/v1/chat/completions',{method:'POST',headers:new Headers({Authorization:'Bearer test'}),body:'{}'});
 assert.equal(b.messages[0].payload.authorization,'Bearer test');b.window.quizNativeResult(b.messages[0].id,{status:401,body:'unauthorized'});const res=await pending;assert.equal(res.ok,false);assert.equal(await res.text(),'unauthorized');assert.equal(b.timers.size,0);
});
test('late native result after timeout is ignored',async()=>{
 const b=bridge();const pending=b.window.fetch('http://mock/v1/chat/completions',{method:'POST',headers:{},body:'{}'});
 const rejected=assert.rejects(pending,/超时/);for(const fn of b.timers.values())fn();await rejected;assert.doesNotThrow(()=>b.window.quizNativeResult(b.messages[0].id,{status:200,body:'{}'}));
});
