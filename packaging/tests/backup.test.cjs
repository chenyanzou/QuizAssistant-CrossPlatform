const {test} = require('node:test');
const assert = require('node:assert/strict');
const backup = require('../web/backup.cjs');
test('favorites and background blur survive restore and are cleared by legacy backups',()=>{
 const target=new Store();
 const saved=backup.exportData(new Store({...data,quiz_favorites:'[1]',quiz_bg_blur:'12'}));
 backup.restoreData(target,saved);
 assert.equal(target.getItem('quiz_favorites'),'[1]');
 assert.equal(target.getItem('quiz_bg_blur'),'12');
 for(const [k,v] of [['quiz_favorites','[1,1]'],['quiz_favorites','[2]'],['quiz_favorites','["1"]'],['quiz_bg_blur','-1'],['quiz_bg_blur','21'],['quiz_bg_blur','0.5']]){
  assert.throws(()=>backup.restoreData(target,{...saved,entries:{...saved.entries,[k]:v}}));
 }
 backup.restoreData(target,backup.exportData(new Store(data)));
 assert.equal(target.getItem('quiz_favorites'),null);
 assert.equal(target.getItem('quiz_bg_blur'),null);
});
class Store {
 constructor(items={}) {this.items={...items};}
 get length(){return Object.keys(this.items).length;}
 key(i){return Object.keys(this.items)[i];}
 getItem(k){return this.items[k] ?? null;}
 setItem(k,v){this.items[k]=v;}
 removeItem(k){delete this.items[k];}
}
const data={quiz_categories:'[{"id":1,"name":"测试"}]',quiz_questions:'[{"id":1,"category_id":1,"content":"测试","answer":"A"}]',quiz_saved_1:'{"questions":[{"id":1,"content":"测试","answer":"A"}],"currentIndex":0}',quiz_ai_config:'{"api_key":"secret"}',quiz_wrong:'[]',quiz_records:'[]',wrong_mastered:'[1]',other:'keep'};
test('complete progress roundtrip excludes credentials and unrelated data',()=>{
 const b=backup.exportData(new Store(data));
 assert.equal(JSON.stringify(b).includes('secret'),false);
 const target=new Store({quiz_ai_config:data.quiz_ai_config,other:'keep',quiz_saved_2:'{}'});
 backup.restoreData(target,b);
 assert.equal(target.getItem('quiz_saved_1'),data.quiz_saved_1);
 assert.equal(target.getItem('wrong_mastered'),data.wrong_mastered);
 assert.equal(target.getItem('quiz_saved_2'),null);
 assert.equal(target.getItem('quiz_ai_config'),data.quiz_ai_config);
 assert.equal(target.getItem('other'),'keep');
});
test('malformed backup leaves current data intact',()=>{
 const s=new Store(data);const before={...s.items};
 for(const b of [{},{format:'quiz-assistant',version:1,entries:{quiz_categories:'{}',quiz_questions:'[]'}},{format:'quiz-assistant',version:1,entries:{other:'"x"'}}]) {
  assert.throws(()=>backup.restoreData(s,b));assert.deepEqual(s.items,before);
 }
});
test('write failure rolls back original data',()=>{
 const s=new Store(data);let failed=false; const original=s.setItem.bind(s);
 s.setItem=(k,v)=>{if(k==='quiz_questions'&&!failed){failed=true;throw Error('Quota');}original(k,v);};
 assert.throws(()=>backup.restoreData(s,backup.exportData(new Store(data))));
 assert.deepEqual(s.items,data);
});
test('rejects malformed optional data before writing anything',()=>{
 for(const [key,value] of Object.entries({quiz_wrong:'null',quiz_records:'{}',wrong_mastered:'["x"]',quiz_tried:'{}',quiz_bg:'{}',quiz_saved_1:'{"questions":[],"currentIndex":9}',quiz_saved_bad:'null'})){
  const s=new Store(data),before={...s.items};const b=backup.exportData(new Store(data));b.entries[key]=value;
  assert.throws(()=>backup.restoreData(s,b),key);assert.deepEqual(s.items,before);
 }
});
test('rejects invalid question fields and duplicate ids',()=>{
 for(const patch of [{options:{}},{question_type:'unknown'},{category_id:'1'},{analysis:[]}]){
  const b=backup.exportData(new Store(data));b.entries.quiz_questions=JSON.stringify([{id:1,category_id:1,content:'题',answer:'A',...patch}]);assert.throws(()=>backup.validate(b));
 }
 const b=backup.exportData(new Store(data));const qs=JSON.parse(b.entries.quiz_questions);b.entries.quiz_questions=JSON.stringify([...qs,...qs]);assert.throws(()=>backup.validate(b));
});
test('accepts complete saved exam and intentionally empty bank',()=>{
 const b=backup.exportData(new Store(data));b.entries.quiz_saved_1=JSON.stringify({questions:JSON.parse(data.quiz_questions),currentIndex:0,answers:{1:'A'},results:{},submitted:{},correctCount:0,wrongCount:0,mode:'exam',timeLimit:1,timeLeft:30,deadline:Date.now()+30000});assert.doesNotThrow(()=>backup.validate(b));
 b.entries={quiz_categories:'[]',quiz_questions:'[]',quiz_saved_0:'null'};assert.doesNotThrow(()=>backup.validate(b));
});

test('transparency settings round-trip, reject invalid percentages and clear on legacy restore',()=>{
 const target=new Store();
 const saved=backup.exportData(new Store({...data,quiz_nav_transparency:'0',quiz_card_transparency:'100'}));
 backup.restoreData(target,saved);
 for(const [key,value] of [['quiz_nav_transparency','0'],['quiz_card_transparency','100']]){
  assert.equal(target.getItem(key),value);
  for(const bad of ['-1','101','0.5','"40"','null']){
   assert.throws(()=>backup.restoreData(target,{...saved,entries:{...saved.entries,[key]:bad}}));
   assert.equal(target.getItem(key),value);
  }
 }
 backup.restoreData(target,backup.exportData(new Store(data)));
 assert.equal(target.getItem('quiz_nav_transparency'),null);
 assert.equal(target.getItem('quiz_card_transparency'),null);
});
