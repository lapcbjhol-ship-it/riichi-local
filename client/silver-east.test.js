'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const {Session}=require('./feed');
const {inspectTable}=require('../lib/input');
const {boundary}=require('./match');
const {eastProgress}=require('./mortal/actions');
const seats=[10101,10202,10303,10404];
function table(id=5,mode=1) {
  return {...inspectTable({seat_list:seats,robots:[],players:seats.map(account_id=>({account_id})),
    is_game_start:false,game_config:{category:2,meta:{mode_id:id},mode:{mode,ai:false,
      detail_rule:{init_point:0,fandian:0,dora_count:0,time_fixed:0,time_add:0}}}},new Set([10101])),at:1000};
}
const first={kind:'start',at:1200,wind:0,dealer:0,honba:0,sticks:0,scores:Array(4).fill(25000)};
test('银之间四人东入口只接指定新桌，东、南入口互斥',()=>{
  const read=(t,opts={},s=first)=>new Session({ranked:true,since:900,format:'east',...opts}).update([t,s],1500);
  assert.equal(read(table()).state,'idle');
  for(const t of [table(2),table(6,2),table(5,2),table(5,11),{...table(),fresh:false},{...table(),practice:true}])
    assert.equal(read(t).state,'stop');
  assert.equal(read(table(),{resume:true}).state,'stop');
  assert.equal(read(table(),{format:'hanchan'}).state,'stop');
  assert.equal(read(table(),{},{...first,dealer:1}).state,'stop');
});
test('东四庄家未居首须连庄，无人三万须南入，普通终局及击飞停止',()=>{
  const end={kind:'end',result:'win',scores:[35000,24000,23000,18000],winners:[0]};
  const finish=(wind,dealer,patch={})=>boundary('east',{wind,dealer},{...end,...patch});
  assert.equal(finish(0,2),'open');
  assert.equal(finish(0,3),'final');
  assert.equal(finish(0,3,{winners:[3]}),'open');
  assert.equal(finish(0,3,{scores:[21000,29000,25000,25000]}),'open');
  assert.equal(finish(0,3,{scores:[23000,24000,18000,35000],winners:[3]}),'possible');
  assert.equal(finish(1,0),'possible');
  assert.equal(finish(0,1,{scores:[50000,25000,26000,-1000]}),'final');
});
test('东风战仅调整进度行，场风、局数和自风编码不变',()=>{
  const obs=new Float32Array(1012*34);
  obs[25*34+27]=1;obs[26*34+28]=1;obs[22*34]=1;
  obs.fill(3/7,27*34,28*34);
  const original=obs.slice();
  eastProgress({obs},{wind:0,dealer:3},'hanchan');
  assert.deepEqual(obs,original);
  eastProgress({obs},{wind:0,dealer:3},'east');
  assert.deepEqual(obs.slice(0,27*34),original.slice(0,27*34));
  assert.deepEqual(obs.slice(28*34),original.slice(28*34));
  assert.ok(obs.slice(27*34,28*34).every(v=>v===1));
});
