'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {inspectTable,event}=require('../lib/input');
const {scanPractice,lastPractice,evaluate,meld,practiceDisplay}=require('../lib/practice');
const {audit,auditCsv,fmt}=require('../lib/practice-report');
const ids=new Set([9999]);
function table(){
  return {seat_list:[9999,11,12,13],players:[{account_id:9999}],is_game_start:false,
    game_config:{mode:{ai:true,mode:3,detail_rule:{dora_count:3}},category:1,meta:{}}};
}
const ready=inspectTable(table(),ids);
const start={kind:'start',wind:0,dealer:0,scores:[25000,25000,25000,25000],
  tiles:'1m 2m 3m 4m 5m 6m 1s 2s 3s 6p 7p 8p 4z 4z'.split(' '),
  doras:['1p'],honba:0,sticks:0,left:69,op:{seat:0,list:[{type:1},{type:8}]}};
test('只接受三名电脑的完整四人练习桌',()=>{
  assert(ready.practice && ready.fresh);
  for (const mutate of [t=>t.game_config.mode.ai=false,t=>t.seat_list.pop(),
    t=>t.seat_list[2]=123456,t=>t.game_config.meta.contest_uid=2,t=>t.players.push({account_id:123456}),
    t=>t.game_config.mode.mode=1,t=>t.game_config.mode.detail_rule.some_mode=true]){
    const t=table();mutate(t);assert(!inspectTable(t,ids).practice);
  }
  assert.equal(event('{"access_token":"ignored"}',ids),null);
});
test('断线、错行、换桌清空上下文，已结算的牌不能当作新回合',()=>{
  for (const e of [{kind:'sync'},{kind:'unknown'},{kind:'broken'},{kind:'table',practice:false}]){
    assert.equal(lastPractice([ready,start,e],false),null);
    assert.equal(lastPractice([ready,start,e,{kind:'end'}],true),null);
  }
  assert.equal(lastPractice([ready,start,{kind:'end'}],false),null);
  assert.equal(lastPractice([{...ready,fresh:false},start],false),null);
  assert.equal(lastPractice([ready,start],true),null);
});
test('庄家起手第 14 张、和牌匹配、操作校验',()=>{
  const history=lastPractice([ready,start,{kind:'end',winners:[0]}],true);
  const out=evaluate(history);
  assert.equal(out.wind,'东');assert.equal(out.decisions[0].action,'自摸');
  assert.equal(out.decisions[0].match,true);
  assert.throws(()=>evaluate({me:0,events:[{...start,op:{seat:1,list:[{type:8}]}}]}));
  assert.throws(()=>evaluate({me:0,events:[{...start,op:{seat:0,list:[{type:1}]}}]}));
  assert.throws(()=>evaluate({me:0,events:[{...start,tiles:start.tiles.slice(1)}]}));
});
test('红五、吃碰和大明杠的方向编码',()=>{
  assert.equal(meld({seat:3,froms:[3,3,2],tiles:['7p','9p','8p']}),'p78-9');
  assert.equal(meld({seat:0,froms:[0,0,1],tiles:['7z','7z','7z']}),'z777+');
  assert.equal(meld({seat:1,froms:[1,1,3],tiles:['0s','5s','5s']}),'s505=');
  assert.equal(meld({seat:0,froms:[0,0,0,2],tiles:['5p','0p','5p','5p']}),'p5505=');
  assert.throws(()=>meld({seat:1,froms:[1,2,3],tiles:['5p','5p','5p']}));
});
test('庄家第一巡按 14 张统一排序，后续摸牌仍在最右，不改动策略输入',()=>{
  const hand='2m 0m 5m 8m 4p 6p 8p 2s 3s 4z 4z 6z 7z 7p'.split(' ');
  const d={tile:'7z',hand,position:13,fromDraw:false};
  const before=structuredClone(d);
  const sorted=practiceDisplay(d,true);
  assert.deepEqual(sorted.hand,'2m 0m 5m 8m 4p 6p 7p 8p 2s 3s 4z 4z 6z 7z'.split(' '));
  assert.equal(sorted.position,14);
  assert.equal(practiceDisplay({...d,tile:'7p',position:14,fromDraw:true},true).position,7);
  assert.equal(practiceDisplay(d,false),d);
  assert.deepEqual(d,before);
  assert.equal(practiceDisplay({...d,hand:hand.slice(0,13)},true).opening,undefined);
});
test('整场复盘只汇合同桌连续完成的局，跳过未结算的局',()=>{
  const end={kind:'end',winners:[0],result:'win'};
  const h=[start,end];
  assert.equal(scanPractice([ready,...h,...h,start]).completed.length,2);
  for(const boundary of [{kind:'sync'},{kind:'unknown'},{kind:'broken'},{kind:'table',practice:false}])
    assert.equal(scanPractice([ready,...h,boundary,...h]).completed.length,1);
  const s=scanPractice([ready,...h,...h,ready,...h,start]);
  assert.equal(s.completed.length,1);assert.equal(s.hand.events.length,1);
  assert.equal(scanPractice([ready,...h,start,...h]).completed.length,1);
});
test('流局和和牌结算只取分数与听牌标记，导出不带身份、暗手或时间',()=>{
  const read=a=>event(JSON.stringify({level:'INFO',time:'2026-10-01T01:02:03Z',message:JSON.stringify(a)}),ids);
  const draw=read({gameend:false,scores:[{old_scores:[25000,25000,24000,24000],
    delta_scores:[-1500,-1500,1500,1500]}],players:[false,false,true,true].map(tingpai=>({tingpai,hand:'PRIVATE'}))});
  assert.deepEqual(draw.scores,[23500,23500,25500,25500]);
  assert.deepEqual(draw.tenpai,[false,false,true,true]);assert(!JSON.stringify(draw).includes('PRIVATE'));
  const scoreless=flags=>read({gameend:false,scores:[{old_scores:[22600,20500,18200,38700],delta_scores:[]}],
    players:flags.map(tingpai=>({tingpai}))});
  for(const flag of [false,true])assert.deepEqual(scoreless(Array(4).fill(flag)).scores,[22600,20500,18200,38700]);
  assert.equal(scoreless([false,true,false,true]).scores,undefined);
  const end=read({hules:[{seat:0,hand:'PRIVATE'}],scores:[31000,23000,23000,23000]});
  const rows=audit([{me:0,events:[start,end]}]);
  assert.equal(rows[0].matches,1);assert.equal(rows[0].after,31000);
  const csv=auditCsv(rows);assert.match(csv,/自摸/);assert.doesNotMatch(csv,/PRIVATE|9999|2026|4z|account/i);
  assert.equal(csv.trim().split('\r\n').length,2);
  assert.throws(()=>audit([{me:0,events:[start,end]},{me:0,events:[start,end]}]),/分数不连续/);
  assert.equal(fmt(null),'无法确认');
});
test('不能从后续事件确定本人是否跳过时不计为一致',()=>{
  const missed={kind:'end',result:'win',winners:[2]};
  const [d]=evaluate({me:0,events:[start,missed]}).decisions;
  assert.equal(d.played,null);
  assert.equal(d.match,null);
});
