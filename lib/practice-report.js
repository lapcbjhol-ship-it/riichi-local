'use strict';

const {evaluate}=require('./practice');
const {requireThat:check}=require('./input');
const {tileName,meldTiles}=require('./replay');
const {round,BOTS}=require('./config');

const name=t=>tileName(t[1]+t[0]);
const fmt=t=>{
  if (!t) return '无法确认';
  if (t.tile) return t.action+name(t.tile);
  if (!t.meld) return t.action;
  return t.action+' '+meldTiles(t.meld).map(v=>tileName(v.tile)+(v.claimed?'*':'')).join(' ');
};
const same=(x,y)=>x.action===y.action&&x.tile===y.tile&&x.meld===y.meld;
function resultOf(e,me) {
  if (e.result==='abort') return '途中流局';
  if (e.result==='draw') return e.tenpai?(e.tenpai[me]?'流局听牌':'流局未听'):'流局';
  return e.winners.includes(me)?'本家和牌':'其他家和牌';
}
function methodOf(events,me) {
  const end=events.at(-1),prev=events.at(-2);
  if(end.result!=='win' || !end.winners.length || !prev)return '';
  const won=end.winners.includes(me);
  if(prev.kind==='draw' && end.winners.includes(prev.seat))return won?'本家自摸':'他家自摸';
  if(prev.kind==='start' && end.winners.includes(prev.dealer))return won?'本家自摸':'他家自摸';
  if(prev.kind==='discard' || prev.kind==='kan')return won?'本家荣和':prev.seat===me?'本家放铳':'他家荣和';
  return '';
}

// Compare (1) a sequential review, (2) independent decisions with no future
// events or settlement supplied, and (3) what the subsequent record shows.
// Never copy the log stream, account, wall clock or concealed hands to CSV.
function audit(hands,key='full') {
  check(hands.length>0,'缺少已完成的练习局');
  return hands.map(({me,events,format},h)=>{
    const start=events[0],end=events.at(-1);
    check(end.kind==='end' && me===hands[0].me,'练习局尚未结束或座位变更');
    const previous=h && hands[h-1].events.at(-1).scores;
    if (previous) check(previous.every((n,i)=>n===start.scores[i]),'练习局间分数不连续');
    const {wind,decisions}=evaluate({me,events,format},key);
    const moves=decisions.map(d=>{
      const prefix=events.slice(0,d.event+1);
      const solo=evaluate({me,events:prefix,format},key,true,true).decisions.at(-1);
      check(solo && solo.branch===d.branch && same(solo,d),'逐步复算与连续复盘的策略选择不同');
      const e=prefix.at(-1);
      const trigger=e.kind==='start'?'庄家起手':e.kind==='draw'?'摸'+name(e.tile):
        e.kind==='meld'?'鸣牌后':e.kind==='kan'?'他家杠'+name(e.tile):'他家打'+name(e.tile);
      return {trigger,advice:fmt(solo),actual:fmt(d.played),match:d.match,...(solo.branch?{branch:solo.branch}:{}),
        action:solo.action,shanten:solo.shanten,risk:solo.risk,outs:solo.outs};
    });
    const rank=end.scores?1+end.scores.filter((n,i)=>n>end.scores[me]||(n===end.scores[me]&&i<me)).length:null;
    return {strategy:key?.label??(key==='ranked'?'综合攻守（国士检查）':BOTS[key].name),
      round:round({zhuangfeng:start.wind,jushu:start.dealer}),rank,
      honba:start.honba,wind,result:resultOf(end,me),method:methodOf(events,me),before:start.scores[me],after:end.scores?.[me],
      matches:moves.filter(m=>m.match===true).length,unknown:moves.filter(m=>m.match==null).length,moves};
  });
}

function auditCsv(report) {
  const rows=[['局次','本场','本家','策略','序号','触发','策略建议','记录动作','一致','舍牌后向听数','有效牌未见张数','有效牌明细','立直危险度指标']];
  const mixed=report.some(h=>h.moves.some(d=>d.branch));
  if(mixed)rows[0].push('建议来源');
  for (const h of report) h.moves.forEach((d,i)=>{
    const count=d.outs?.reduce((s,t)=>s+t.n,0);
    rows.push([h.round,h.honba,h.wind,h.strategy,i+1,d.trigger,d.advice,d.actual,
      d.match==null?'无法确认':d.match?'是':'否',d.shanten,count,d.outs?.map(t=>t.name+'×'+t.n).join(' '),d.risk,
      ...(mixed?[d.branch]:[])]);
  });
  return '\ufeff'+rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';
}

module.exports={audit,auditCsv,fmt};
