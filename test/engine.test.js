'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {config,gameSpec,IDS}=require('../lib/config');
const {simulate,makeWall,random32,rules}=require('../lib/engine');
const {runBatch}=require('../lib/batch');
const {verifyReplay,frameAt,analysis,normalize}=require('../lib/replay');
const {archive,unpack}=require('../lib/archive');
const {visibleAt}=require('../lib/perspective');
const {explain}=require('../lib/explain');
const {resultsCsv,summaryCsv,aggregate,summarize,overview}=require('../lib/stats');
const fast={mode:'hand',players:['speed','safe','call','speed'],seed:420};
test('配置边界、种子回绕、轮庄',()=>{
  for(const c of [{games:0},{games:10001},{seed:NaN},{seed:2**32},{seed:-1},{mode:'__proto__'},{players:['full']},{players:['call','safe','speed','toString']},{paired:1}]){
    assert.throws(()=>config(c));
  }
  const c=config({games:5,seed:4294967295});
  assert.deepEqual(gameSpec(c,1),{seed:0,dealer:1});
  assert.throws(()=>gameSpec(c,5));
  c.paired=true;
  assert.deepEqual(gameSpec(c,3),{seed:4294967295,dealer:3});
  assert.deepEqual(gameSpec(c,4),{seed:0,dealer:0});
});
test('136 张牌，三赤，各四张，异常时恢复随机源',()=>{
  const prev=Math.random;
  const wall=makeWall(rules('east'),random32(0));
  assert.equal(wall._pai.length,136);
  assert.equal(wall._pai.filter(p=>p[1]==='0').length,3);
  const count={};
  for(const tile of wall._pai){const key=normalize(tile);count[key]=(count[key]||0)+1;}
  assert.equal(Object.keys(count).length,34);
  assert(Object.values(count).every(n=>n===4));
  assert.throws(()=>makeWall(rules('hand'),()=>{throw Error('test');}));
  assert.equal(Math.random,prev);
});
test('单局流局立即结算，剩余供托归第一名',()=>{
  const {row,paipu}=simulate({...fast,seed:9,players:Array(4).fill('speed')});
  assert.equal(row.hands,1);assert.equal(row.draws,1);
  assert(verifyReplay(paipu));
  assert.deepEqual(frameAt(paipu,0,paipu.log[0].length-1).defen,paipu.defen);
});
test('同种子复现，四场同牌，次组换牌',()=>{
  const c=config({...fast,games:5,paired:true});
  const games=Array.from({length:5},(_,i)=>simulate(c,i).paipu);
  assert.deepEqual(simulate(c,2).paipu,games[2]);
  for(let i=0;i<4;i++){
    assert.equal(games[i].qijia,i);
    assert.deepEqual(games[0].log[0][0],games[i].log[0][0]);
  }
  assert.notDeepEqual(games[4].log[0][0],games[0].log[0][0]);
});
test('双响只计一次放铳，重复副露只计一局，庄家偏移正确',()=>{
  const c=config({...fast,games:3});
  const p={qijia:2,rank:[4,1,3,2],defen:[17000,33000,22000,28000],point:['-33','43','-18','8'],
    log:[[{qipai:{jushu:1}},{fulou:{l:2,m:'s345-'}},{fulou:{l:2,m:'p333+'}},{dapai:{l:1,p:'p3_*'}},
      {hule:{l:0,baojia:1}},{hule:{l:2,baojia:1}}]]};
  const r=summarize(c,2,p);
  assert.deepEqual(r.stats.map(s=>s.win),[0,1,0,1]);
  assert.deepEqual(r.stats.map(s=>s.dealIn),[1,0,0,0]);
  assert.equal(r.stats[1].open,1);assert.equal(r.stats[0].riichi,1);
});
test('一场全策略半庄，回放、向听分析和牌谱导入',()=>{
  const c=config({mode:'hanchan'});
  const {row,paipu:p}=simulate(c);
  assert.equal(row.hands,11);
  assert(verifyReplay(p));
  assert(p.log.some(h=>h.at(-2).hule));
  assert.equal(p.log[0].at(-1).pingju.name,'荒牌平局');
  for(const [h,log] of p.log.entries()){
    assert.equal(frameAt(p,h,0).shan.paishu,70);
    const events=log.map((e,k)=>e.dapai?k:-1).filter(k=>k>0);
    const k=events[Math.floor(events.length/2)];
    const a=analysis(p,h,k);
    assert.equal(a.filter(x=>x.chosen).length,1);
    assert(a.every(x=>x.waits.every(w=>w.n>=1&&w.n<=4)));
    assert.deepEqual(analysis(p,h,k),a);
  }
  const file=JSON.parse(JSON.stringify(archive(c,0,p)));
  assert.deepEqual(unpack(file).row,row);
  file.paipu.log[0][1]={constructor:{l:0}};
  assert.throws(()=>unpack(file));
  const edited=structuredClone(p);
  edited.log[1][0].qipai.defen[0]+=1000;
  assert.throws(()=>verifyReplay(edited));
});
test('同一张牌的分析不读取其他家的暗手与未来事件',()=>{
  const {paipu:p}=simulate(fast);
  const e=p.log[0].findIndex(x=>x.dapai);
  const q=p.log[0][0].qipai;
  const actual=analysis(p,0,e);
  [q.shoupai[1],q.shoupai[2]]=[q.shoupai[2],q.shoupai[1]];
  p.log[0].splice(e+1);
  assert.deepEqual(analysis(p,0,e),actual);
});
test('逐步复算只接收舍牌前的本家信息，四策略结果一致',()=>{
  const {paipu:p,options:c}=require('../测试结果/第一场完整牌谱.json');
  for(const k of [72,74,76,78]){
    const d=p.log[0][k].dapai;
    const view=visibleAt(p,0,k,c);
    assert.equal(view.messages[0].qipai.shoupai.filter(Boolean).length,1);
    assert(view.messages[0].qipai.shoupai[d.l]);
    for(const m of view.messages) {
      const draw=m.zimo||m.gangzimo;
      if(draw && draw.l!==d.l)assert.equal(draw.p,'');
    }
    assert.equal(view.messages.at(-1).zimo.l,d.l);
    const direct=explain(view);
    assert.equal(direct.selected,d.p);
    if (view.key==='full') {
      assert(direct.detail.some(x=>x.ev>0));
      assert(direct.detail.some(x=>x.risk>0));
    }
  }
});
test('多线程和串行逐场一致，统计与 CSV 顺序可复核',async()=>{
  const c=config({...fast,mode:'east',games:4});
  const saved=[];
  const a=await runBatch(c,{jobs:1,keep:true,onResult:(row,p)=>{saved[row.index]=p;}});
  const b=await runBatch(c,{jobs:3,keep:true,onResult:(row,p)=>{
    assert.deepEqual(p,saved[row.index]);assert(verifyReplay(p));
  }});
  assert.deepEqual(a,b);
  assert.deepEqual(aggregate(b.rows),b.total);
  assert.equal(b.total.stats.reduce((n,s)=>n+s.rank,0),10*c.games);
  assert.equal(b.total.stats.reduce((n,s)=>n+s.score,0),100000*c.games);
  assert.equal(overview(b.total).length,IDS.length);
  assert.equal(resultsCsv(c,b.rows).trim().split('\r\n').length,1+4*c.games);
  assert.equal(summaryCsv(c,b.total).trim().split('\r\n').length,5);
  await assert.rejects(runBatch(c,{jobs:0}));
  await assert.rejects(runBatch(c,{jobs:1,onResult(){throw Error('cancel');}}),/cancel/);
});
