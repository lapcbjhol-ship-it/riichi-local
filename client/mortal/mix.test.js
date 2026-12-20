'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {mixedStrategy}=require('./mix');
const {decision,Session,rejoinTicket}=require('../feed');
const {evaluate}=require('../../lib/practice');
const {audit,auditCsv}=require('../../lib/practice-report');
const {render}=require('../report');

const table={kind:'table',at:1000,me:0,count:4,fresh:true,format:'hanchan',rankedSouth:true,silverSouth:true};
const start={kind:'start',wind:0,dealer:0,honba:0,sticks:0,left:69,at:1500,doras:['1p'],
  tiles:'1m 2m 3m 4m 5m 6m 1s 2s 3s 6p 7p 8p 4z 4z'.split(' '),scores:Array(4).fill(25000),
  op:{seat:0,fixed:8000,extra:20000,list:[{type:1,combos:[]},{type:8,combos:[]}]}};
const end={kind:'end',at:2000,result:'win',winners:[0],scores:[121000,-7000,-7000,-7000]};
const model={id:'582500',choose:()=>({hule:'-'})};
function find(net,condition) {
  for(let i=0;i<128;i++) {
    const key=mixedStrategy(net,i.toString(16).padStart(32,'0'));
    if(condition(key))return key;
  }
  assert.fail('找不到所需的测试种子');
}
test('五五混合按独立提示抽取，只依赖固定的局次、座位与事件序号',()=>{
  const key=mixedStrategy(model,'7'.repeat(32));
  const replay=mixedStrategy(model,key.seed);
  let count=0;
  for(let n=0;n<4096;n++){
    const selected=key.select(start,0,n);
    assert.equal(selected,replay.select({...start,tiles:[],scores:[]},0,n));
    count+=Number(selected===model);
  }
  assert.ok(count>1900&&count<2196);
  assert.throws(()=>mixedStrategy(model,'bad'),/种子/);
  assert.throws(()=>mixedStrategy({...model,id:'298k'}),/582500/);
});
test('同一步只执行选中分支一次，重查、复盘和续接保留来源，切换种子时拒绝续接',()=>{
  for(const useModel of [true,false]){
    let n=0;
    const net={id:'582500',choose:({events})=>{n++;assert.equal(events.length,1);return {hule:'-'};}};
    const key=find(net,k=>(k.select(start,0,0)===net)===useModel);
    const branch=useModel?'582500':'原版';
    const events=[table,start];
    const s=new Session({ranked:true,since:500,strategy:key});
    const t=s.update(events,1600);
    assert.equal(t.type,8);
    assert.equal(t.branch,branch);
    assert.equal(s.update(events.slice(),1620).branch,branch);
    s.submitted();
    assert.equal(s.update(events,1750).state,'pending');
    assert.equal(s.update([...events,end],2010).state,'done');
    assert.equal(n,+useModel);
    const ticket=rejoinTicket(events,key);
    const restore=strategy=>new Session({ranked:true,since:1550,strategy,rejoin:ticket}).update(events,1600);
    const replay=mixedStrategy(net,ticket.seed);
    assert.equal(restore(replay).state,'idle');
    assert.equal(restore(mixedStrategy(net,'f'.repeat(32))).state,'stop');
    assert.equal(restore(net).state,'stop');
    const report=audit([{me:0,events:[start,end]}],replay);
    assert.equal(report[0].moves[0].branch,branch);
    assert.equal(n,useModel?3:0);
    assert.equal(auditCsv(report).trim().split('\n')[1].split(',').at(-1),'"'+branch+'"');
    assert.ok(render(report,true).includes('自摸 <small>（'+branch+'）'));
    assert.ok(!JSON.stringify(report).includes(key.seed));
  }
});
test('吃牌和紧接的舍牌共用一个选择，后续独立提示可再次切换',()=>{
  const open={...start,op:null,tiles:'2m 3m 4m 2p 3p 9p 0s 5s 6s 8s 5z 5z 5z'.split(' ')};
  const discard={kind:'discard',seat:0,tile:'7s',at:2000,op:{seat:1,
    list:[{type:2,combos:[['0s','6s'],['5s','6s'],['6s','8s']]}]}};
  const call={kind:'meld',seat:1,type:0,froms:[1,1,0],tiles:['6s','8s','7s'],at:2100,
    op:{seat:1,list:[{type:1,combos:[['7s']]}]}};
  const net={id:'582500',choose:({events})=>events.length===2?{fulou:'s67-8'}:{dapai:'p9'}};
  const hand={me:1,events:[open,discard,call]};
  for(const branch of ['原版','582500']) {
    const key=find(net,k=>k.select(open,1,1)!==k.select(open,1,2) && (k.select(open,1,1)===net)===(branch==='582500'));
    const [a,b]=evaluate(hand,key).decisions;
    assert.equal(a.action,'吃');assert.equal(b.action,'打');
    assert.equal(a.branch,branch);assert.equal(b.branch,branch);
    const single=decision(hand,true,key);
    assert.equal(single.branch,branch);assert.equal(single.tile,b.tile);
    assert.deepEqual(evaluate(hand,key).decisions.map(d=>d.tile),
      evaluate(hand,branch==='原版'?'ranked':net).decisions.map(d=>d.tile));
  }
});
test('抽到模型但推理失败时停止，不用原版掩盖失败',()=>{
  const net={id:'582500',choose(){throw Error('test')}};
  const key=find(net,k=>k.select(start,0,0)===net);
  const s=new Session({ranked:true,since:500,strategy:key});
  const bad=s.update([table,start],1600);
  assert.equal(bad.state,'stop');
  assert.match(bad.reason,/五五混合/);
  assert.equal(s.update([table,start,end],2100),bad);
});
