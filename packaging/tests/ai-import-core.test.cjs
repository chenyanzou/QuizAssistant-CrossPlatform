const {test}=require('node:test'),assert=require('node:assert/strict');
const core=require('../../web/ai-import-core.js');
test('automatic count accepts the actual number including more than 100 and subjective questions',()=>{
 const data=Array.from({length:137},(_,i)=>({title:'简答题 '+i,options:[],answer:'答案 '+i}));
 assert.equal(core.parse(JSON.stringify(data)).length,137);
 assert.match(core.prompt,/完整提取所有题目（包含主观题）/);
 assert.throws(()=>core.parse(JSON.stringify(data).slice(0,-1)),/缩小页码范围/);
});
test('cleans repeated option labels and maps text answer',()=>{
 const r=core.parse('```json\n'+JSON.stringify([{title:'内存？',options:['A. 内存','B、硬盘','（C）处理器','4. 显卡'],answer:'内存'}])+'\n```',1);
 assert.deepEqual(r,[{title:'内存？',options:['内存','硬盘','处理器','显卡'],answer:'A'}]);
});
test('keeps natural initial letters and decimal numbers',()=>{
 assert.equal(core.cleanOption('A股'),'A股');assert.equal(core.cleanOption('3.14'),'3.14');
 assert.equal(core.cleanOption('A. A、内存'),'内存');
});
test('rejects invalid output without partial import',()=>{
 for(const text of ['解释 []','[]', '[{"title":"题","options":["甲","乙"],"answer":"C"}]', '[{"title":"题","options":["A.","乙"],"answer":"A"}]'])assert.throws(()=>core.parse(text,1));
 assert.throws(()=>core.parse('[{"title":"题","options":["甲","乙"],"answer":"A"}]',2));
});
test('normalizes multiple choice letters and accepts text answers without options',()=>{
 assert.equal(core.parse('[{"title":"题","options":["甲","乙","丙"],"answer":"B,A"}]',1)[0].answer,'AB');
 assert.equal(core.parse('[{"title":"填空","options":[],"answer":"内存"}]',1)[0].answer,'内存');
});
