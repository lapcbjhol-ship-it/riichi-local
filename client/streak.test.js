'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readLog,evidence,timing,fullLength,settlement,joinRuns}=require('./verify-streak.cjs');
const example=[
  '14:20:00.123  等待新桌 · 友人场',
  '14:20:01.536  四人半庄和三名电脑已核实 · 窗口',
  '14:20:08.010  东一局 · 东家 · #1  打 九万（第 6 张）    14.2 ms',
  '14:20:13.741  准备操作 Main {X=33,Y=34}',
  '14:20:14.025    已核对 · 累计 1 个操作，1 次点击',
  '14:20:17.006  东一局 · 东家 · #3  荣和    3.2 ms',
  '14:20:17.942  准备操作 Main {X=110,Y=120}',
  '14:20:18.264    已核对 · 累计 2 个操作，2 次点击',
  '14:20:18.266  本半庄已结束 · 1 局 · 东一局 · 2 个操作 · 2 次点击',
  '14:20:18.267  已释放鼠标',
  '14:20:19.024  整场复算 · 一致 2 / 2',
  '14:20:19.025  图表复盘  运行记录\\半庄复盘-123456.html'
].join('\r\n');
const name='20261219-142000-123.log';
const run=readLog(name,example);
test('末局流局保留原牌谱点数，核实供托后只分给第一名',()=>{
  const a=[{kind:'table',me:0},{kind:'start',sticks:1},{kind:'discard',riichi:true},
    {kind:'end',result:'draw',scores:[40800,14700,30400,12100]}];
  assert.deepEqual(settlement(a),{raw:40800,pot:2000,credited:2000,points:42800});
  a[0].me=1;
  assert.equal(settlement(a).points,14700);
  a[1].sticks=0;
  assert.equal(settlement(a),null);
  a[3].scores=[42800,14700,30400,12100];
  assert.equal(settlement(a).pot,0);
  delete a[3].scores;
  assert.equal(settlement(a),null);
});
test('连庄、提前击飞和西入按实际场风判断是否打满南四局',()=>{
  const history=(...ids)=>ids.flatMap(i=>[{kind:'start',wind:Math.floor(i/4),dealer:i%4},{kind:'end'}]);
  assert.equal(fullLength(history(0,1,2,3,3)),false);
  assert.equal(fullLength(history(0,0,0,1,2,3,4,5,6)),false);
  assert.equal(fullLength(history(0,1,2,3,4,5,6,7).slice(0,-1)),false);
  assert.equal(fullLength(history(0,1,2,3,4,5,7)),false);
  assert.equal(fullLength(history(0,1,2,3,4,5,6,7)),true);
  assert.equal(fullLength(history(0,1,2,3,3,4,5,6,7,7,8)),true);
});
const at=sec=>new Date(2026,11,19,14,20,sec).getTime(),op={fixed:300000};
const table=[
  {kind:'table',fresh:true,practice:true,trainingClock:true,format:'hanchan',count:4,at:at(1)},
  {kind:'start',op,at:at(8)},{kind:'discard',at:at(14)},{kind:'discard',op,at:at(17)},{kind:'end',at:at(18)}
];
test('按操作提示至回执计时，分离庄家起手动画',()=>{
  const {turns,acks,clicks}=evidence(run,table);
  assert.equal(acks,2);
  assert.equal(clicks,2);
  assert.equal(timing(turns.filter(t=>t.kind==='start')).maxMs,6025);
  assert.equal(timing(turns.filter(t=>t.kind!=='start')).maxMs,1264);
  assert.equal(timing([]),null);
});
test('拒绝恢复启动、重复决策和错序回执',()=>{
  for(const bad of [example.replace('等待新桌','已停止'),example.replace('等待新桌','继续'),
    example.replace('累计 1','累计 2'),example.replace('#3','#1'),example.replace('图表复盘','缺失')]){
    assert.throws(()=>evidence(readLog(name,bad),table));
  }
});
test('相邻两桌在同天和跨午夜都需要两份独立完整记录',()=>{
  const nextDay=readLog('20261220-142000-123.log',example);
  const events=[...table,...table.map(e=>({...e,at:e.at+86400000}))];
  const both=[run,nextDay],names=both.map(r=>r.name);
  assert.equal(joinRuns(both,names,events).length,2);
  assert.throws(()=>joinRuns([run,{name:'other'},nextDay],names,events));
  assert.throws(()=>joinRuns(both,names,[...table,{kind:'table',at:at(25)},...events.slice(5)]));
  assert.throws(()=>joinRuns(both,names,table));
  const midnight=readLog('20261219-235959-000.log','23:59:59.123  确认\n00:00:00.123  结算');
  assert.equal(midnight.end-midnight.begin,1000);
});
