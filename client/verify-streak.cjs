'use strict';
// Read-only audit for a run of adjacent training tables. No desktop inputs,
// player identities or raw round streams are written to the result.
const fs=require('node:fs');
const path=require('node:path');
const {source,records}=require('../lib/input');
const {auditCsv}=require('../lib/practice-report');
const {render}=require('./report');
const {verify}=require('./verify-match.cjs');
const logDir=path.join(__dirname,'..','dist','四麻人机助手','运行记录');
const LOG=/^\d{8}-\d{6}-\d{3}\.log$/;
function need(condition,msg){if(!condition)throw Error(msg);}
function readLog(name,text) {
  need(LOG.test(name),'运行日志文件名无效');
  const y=+name.slice(0,4),m=+name.slice(4,6),d=+name.slice(6,8);
  let day=0,prev=0;
  const lines=text.replace(/^\ufeff/,'').trim().split(/\r?\n/).map(line=>{
    const p=/^(\d\d):(\d\d):(\d\d)\.(\d{3})\s+(.+)$/.exec(line);
    need(p,'日志时间格式无效');
    const stamp=()=>new Date(y,m-1,d+day,+p[1],+p[2],+p[3],+p[4]).getTime();
    if(stamp()<prev-12*3600*1000) day++;
    const at=stamp();
    need(at>=prev,'运行日志时间倒退');
    prev=at;
    return {at,msg:p[5]};
  });
  return {name,lines,begin:lines[0].at,end:lines.at(-1).at};
}
function evidence(run,table){
  const {lines,begin,end}=run;
  const has=part=>lines.filter(l=>l.msg.includes(part));
  need(!has('已停止').length&&!has('异常退出').length,'程序曾停止');
  need(has('等待新桌').length===1&&has('四人半庄和三名电脑已核实').length===1,'不是从开局前启动的单次练习');
  need(table[0]?.kind==='table'&&table[0].fresh&&table[0].practice&&table[0].trainingClock&&table[0].format==='hanchan'&&table[0].count===4,'非新开的标准电脑半庄');
  need(begin<=table[0].at&&table.at(-1).kind==='end'&&end>=table.at(-1).at,'未完整覆盖对局');
  const finish=lines.filter(l=>/^(本半庄已结束|按末局点数及未再发牌推断结束)/.test(l.msg));
  need(finish.length===1&&has('已释放鼠标').length===1&&has('整场复算').length===1,'没有完整的结算及复盘记录');
  let pending,clicks=0,acks=0;
  const turns=[];
  for(const {msg,at} of lines){
    const choice=/家 · #(\d+)\s+(\S+).*?([\d.]+) ms$/.exec(msg);
    if(choice){
      const index=Number(choice[1]),ev=table[index];
      need(!pending&&ev?.op&&index>(turns.at(-1)?.index||0),'重复或缺失操作');
      need(at>=ev.at&&at-ev.at<ev.op.fixed,'决策时间超界');
      pending={index,action:choice[2],at,kind:ev.kind,trigger:ev.at,clicks:0};
    } else if(msg.startsWith('准备操作 ')){
      need(pending,'出现无决策的点击');
      pending.clicks++;clicks++;
    } else if(msg.includes('未追加点击')){
      need(pending,'缺少被抢先操作的记录');
      turns.push({...pending,wait:at-pending.trigger,advanced:true});
      pending=null;
    } else if(msg.includes('累计 ')){
      const ack=/累计 (\d+) 个操作，(\d+) 次点击/.exec(msg);
      need(ack&&pending&&pending.clicks>0&&+ack[1]===++acks&&+ack[2]===clicks,'操作与回执不连续');
      need(at>=table[pending.index+1]?.at,'未收到下一条牌谱记录');
      turns.push({...pending,wait:at-pending.trigger,reply:msg.split(' · ')[0]});
      pending=null;
    }
  }
  const done=/· (\d+) 个操作 · (\d+) 次点击/.exec(finish[0].msg);
  need(!pending&&turns.length&&done&&+done[1]===acks&&+done[2]===clicks,'结算与逐步操作数不符');
  const reports=has('图表复盘');
  const file=reports.length===1&&/(半庄复盘-\d+)\.html$/.exec(reports[0].msg);
  need(file,'缺少本场复盘');
  return {turns,clicks,acks,report:file[1],estimated:finish[0].msg.startsWith('按末局')};
}
function timing(turns) {
  if(!turns.length)return null;
  const delays=turns.map(t=>t.wait).sort((a,b)=>a-b);
  const worst=turns.find(t=>t.wait===delays.at(-1));
  const percentile=p=>delays[Math.ceil(p*delays.length)-1];
  return {n:delays.length,medianMs:percentile(.5),p95Ms:percentile(.95),maxMs:worst.wait,
    maxIndex:worst.index,maxAction:worst.action};
}
function fullLength(table) {
  // A negative score can end a valid room early. Require each dealer in
  // both East and South and an end record for the final hand.
  const starts=table.filter(e=>e.kind==='start');
  if(table.at(-1)?.kind!=='end'||table.filter(e=>e.kind==='end').length!==starts.length)return false;
  let next=0;
  for(const start of starts) {
    const ordinal=start.wind*4+start.dealer;
    if(ordinal===next)next++;
    else if(ordinal!==next-1)return false;
  }
  return next>=8;
}
// The last exhaustive draw can leave a riichi pot outside the four scores.
// Keep the original record and reconcile it only when the pot balances.
function settlement(table) {
  const end=table.at(-1),me=table[0].me,scores=end.scores;
  if(end.kind!=='end'||scores?.length!==4||!scores.every(Number.isSafeInteger))return null;
  const raw=scores[me],gap=100000-scores.reduce((a,b)=>a+b,0);
  if(gap===0)return {raw,pot:0,credited:0,points:raw};
  const start=table.findLastIndex(e=>e.kind==='start');
  if(gap<0||end.result!=='draw'||start<0)return null;
  const sticks=table[start].sticks+table.slice(start+1).filter(e=>e.kind==='discard'&&e.riichi).length;
  if(sticks*1000!==gap)return null;
  const credited=me===scores.indexOf(Math.max(...scores))?gap:0;
  return {raw,pot:gap,credited,points:raw+credited};
}
function correlate(run,table,dir=logDir) {
  const {turns,acks,clicks,report,estimated}=evidence(run,table);
  const {rows,summary,checks}=verify(table);
  need(!summary.different&&summary.actions===turns.length,'逐事件复算有分歧');
  need(checks.every(([i,action],k)=>i===turns[k].index&&action===turns[k].action),'行动与原始决策序列不符');
  need([['csv',auditCsv(rows)],['html',render(rows)]].every(([ext,expected])=>
    fs.readFileSync(path.join(dir,report+'.'+ext),'utf8')===expected),'复算与自动生成的复盘文件不同');
  const disputed=rows.flatMap(h=>h.moves).flatMap((m,k)=>m.match==null?
    [{index:turns[k].index,action:m.action,reply:turns[k].reply||'局面已推进'}]:[]);
  return {log:run.name,report,...summary,acks,clicks,estimated,disputed,
    full:fullLength(table),lastHand:rows.at(-1).round,lastHonba:rows.at(-1).honba,settlement:settlement(table),
    advanced:turns.length-acks,regular:timing(turns.filter(t=>t.kind!=='start'&&!t.advanced)),
    dealer:timing(turns.filter(t=>t.kind==='start'))};
}
function joinRuns(logs,names,events) {
  need(names.length>0&&names.every(n=>LOG.test(n)),'请传入待核对的 .log 文件名');
  const start=logs.findIndex(r=>r.name===names[0]);
  need(start>=0&&names.every((n,i)=>n===logs[start+i]?.name),'运行日志不相邻或顺序不符');
  const runs=logs.slice(start,start+names.length);
  need(runs.every((r,i)=>!i||r.begin>runs[i-1].end),'程序运行时间有重叠');
  const starts=events.map((e,i)=>e.kind==='table'?i:-1).filter(i=>i>=0);
  const within=starts.filter(i=>events[i].at>=runs[0].begin&&events[i].at<=runs.at(-1).end);
  need(within.length===runs.length,'两次启动期间存在其他对局或缺少牌谱');
  return runs.map((run,i)=>{
    const first=within[i],next=starts[starts.indexOf(first)+1]??events.length;
    const table=events.slice(first,next);
    need(table[0].at>=run.begin&&table[0].at<=run.end,'开局时间未落在对应进程内');
    return {run,table};
  });
}
function auditRuns(names) {
  const all=fs.readdirSync(logDir).filter(n=>LOG.test(n)).sort();
  const logs=all.map(n=>names.includes(n)?readLog(n,fs.readFileSync(path.join(logDir,n),'utf8')):{name:n});
  need(names.length&&names.every(n=>all.includes(n)),'请传入运行记录目录中的日志文件名');
  const sourceData=source(),events=[];
  const begin=logs.find(r=>r.name===names[0]).begin;
  for(const file of sourceData.files().reverse()){
    const data=[...records(file,sourceData.ids)];
    events.unshift(...data);
    if(data.length&&data[0].at<=begin)break;
    if(data.some(e=>e.kind==='table'&&e.at>=begin)&&data.filter(e=>e.kind==='table'&&e.at>=begin).length>=names.length)break;
  }
  return joinRuns(logs,names,events).map(({run,table})=>correlate(run,table));
}
if(require.main===module) {
  try {
    const strict=process.argv[2]==='--full';
    const results=auditRuns(process.argv.slice(strict?3:2));
    console.log(JSON.stringify(results,null,2));
    if(strict&&!results.every(r=>r.full))process.exitCode=2;
  }
  catch(err) {console.error(/^[\d \u4e00-\u9fff、.a-z]+$/.test(err.message)?err.message:'未能核对连续半庄');process.exitCode=1;}
}
module.exports={readLog,evidence,timing,fullLength,settlement,joinRuns,auditRuns};
