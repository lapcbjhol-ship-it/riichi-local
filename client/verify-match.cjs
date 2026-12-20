'use strict';
// Read-only, one hanchan. Supply no events to the live bridge or desktop.
const fs=require('node:fs');
const path=require('node:path');
const {source,records}=require('../lib/input');
const {scanPractice}=require('../lib/practice');
const {audit}=require('../lib/practice-report');
const {save}=require('./report');
const {Session}=require('./feed');
function readLast() {
  const s=source();
  for(const file of s.files().reverse()) {
    const list=[...records(file,s.ids)];
    const first=list.findLastIndex(e=>e.kind==='table'&&e.format==='hanchan'&&e.practice&&e.trainingClock&&e.fresh);
    if(first<0)continue;
    const more=list.findIndex((e,i)=>i>first && e.kind==='table');
    return list.slice(first,more<0?undefined:more);
  }
  throw Error('没有找到 300 + 0 秒的四人电脑半庄');
}
function verify(a,progress=false) {
  const session=new Session({since:a[0].at-1});
  let frame,forced=0;
  const counts={},checks=[];
  for (const [i,e] of a.entries()){
    frame=session.update(a.slice(0,i+1),e.at);
    if(frame.state==='stop')throw Error('第 '+i+' 条 · '+frame.reason);
    if(frame.state==='turn') {
      checks.push([i,frame.action]);
      counts[frame.action]=(counts[frame.action]||0)+1;
    }
    if(frame.state==='idle' && e.op && e.kind==='draw' && e.seat===a[0].me) forced++;
    if(frame.state==='done' && i!==a.length-1)throw Error('提前结束');
  }
  if(frame.state==='settling' && Date.now()-a.at(-1).at>=38000)
    frame=session.update(a.slice(),a.at(-1).at+38000);
  if(frame.state!=='done'&&!progress)throw Error('最近的半庄还没有完整结束，不导出中间结果');
  const {completed}=scanPractice(a);
  const rows=audit(completed);
  const moves=rows.flatMap(r=>r.moves);
  const summary={hands:rows.length,records:a.length,state:frame.state,actions:checks.length,counts,
    forced,confirmed:moves.filter(m=>m.match===true).length,
    different:moves.filter(m=>m.match===false).length,unconfirmed:moves.filter(m=>m.match==null).length,
    won:rows.filter(r=>r.result==='本家和牌').length,
    score:rows.at(-1)?.after,rank:rows.at(-1)?.rank,
    seconds:Math.round((a.at(-1).at-a[0].at)/1000)};
  if(frame.state==='done' && (summary.hands!==frame.round || moves.length!==checks.length ||
      moves.some((m,i)=>m.action!==checks[i][1])))throw Error('动作顺序、局数或动作总数与逐步复算不一致');
  return {rows,summary,checks};
}
if(require.main===module) {
  try {
    const partial=process.argv[2]==='--progress';
    const {rows,summary}=verify(readLast(),partial);
    console.table(rows.map(h=>({局次:h.round,本场:h.honba,自风:h.wind,结果:h.result,局后:h.after,顺位:h.rank,
      决策:h.moves.length,一致:h.matches,未确认:h.unknown})));
    console.log(JSON.stringify(summary));
    if(!partial && process.argv[2]) {
      const dest=path.resolve(process.argv[2]);
      fs.mkdirSync(dest,{recursive:true});
      const names=save(rows,dest,'四麻半庄实测');
      console.log(names.html,names.file);
    }
    if(summary.different>0)process.exitCode=2;
  } catch(err) {
    console.error(/^[ \d+\u4e00-\u9fff、·，]+$/.test(err.message)?err.message:'未能完成本机半庄核对');
    process.exitCode=1;
  }
}
module.exports={verify};
