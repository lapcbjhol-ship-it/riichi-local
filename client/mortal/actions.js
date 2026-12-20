'use strict';
const {requireThat:check}=require('../../lib/input');
const {meldTiles,meldName}=require('../../lib/replay');
const {base,rank,id,observed,verifyView}=require('./events');
const reverse=p=>p[1]+p[0];
const sorted=ts=>ts.slice().sort().join('|');
const redCount=ts=>ts.filter(t=>t[0]==='0').length;
const chiId=(own,claimed)=>38+own.filter(t=>rank(t)<rank(claimed)).length;

function discardActions(player,e,reach) {
  const list=e.op.list,discard=list.find(o=>o.type===1),declaration=list.find(o=>o.type===7);
  const answers=new Map();
  if(!discard || (reach&&!declaration))return answers;
  const forbid=discard.combos.flat().map(base);
  const allowed=declaration?.combos.flat().map(base);
  for(const p of player.get_dapai(player.shoupai)||[]) {
    const t=reverse(p);
    if(forbid.includes(base(t)) || (reach&&!allowed.includes(base(t))))continue;
    // The physical draw is last. Prefer a matching drawn copy to a hand copy.
    if(!answers.has(id(t)) || p.includes('_'))answers.set(id(t),{dapai:p+(reach?'*':'')});
  }
  return answers;
}
function options(player,e,me) {
  const h=player.shoupai,list=e.op.list,has=n=>list.some(o=>o.type===n);
  const actions=discardActions(player,e,false);
  const draw=e.kind==='draw'||e.kind==='start',reaction=e.kind==='discard'||e.kind==='kan';
  if(draw && has(7) && discardActions(player,e,true).size)actions.set(37,{reach:true});
  if(draw && has(10))actions.set(44,{daopai:'-'});
  if((draw&&has(8))||(reaction&&has(9)))actions.set(43,{hule:'-'});
  if(reaction && e.seat!==me)actions.set(45,{});
  if(draw && h.lizhi && !has(1) && e.tile) {
    // Client handles the forced tsumogiri after declining a riichi kan or win.
    actions.set(id(e.tile),{});
  }
  if(e.kind==='discard' && e.seat!==me) {
    const p=reverse(e.tile)+['','+','=','-'][(4+e.seat-me)%4];
    const preferred=new Map();
    for(const [type,method] of [[2,'get_chi_mianzi'],[3,'get_peng_mianzi'],[5,'get_gang_mianzi']]) {
      const op=list.find(o=>o.type===type);
      if(!op)continue;
      for(const m of player[method](h,p)||[]) {
        const own=meldTiles(m).filter(a=>!a.claimed).map(a=>reverse(a.tile));
        if(!op.combos.some(c=>sorted(c)===sorted(own)))continue;
        const code=type===2?chiId(own,e.tile):type===3?41:42;
        // V4 has no red/non-red split for calls. Consume the red five when offered.
        if(!actions.has(code) || redCount(own)>preferred.get(code)) {
          actions.set(code,{fulou:m});
          preferred.set(code,redCount(own));
        }
      }
    }
  }
  if(draw && (has(4)||has(6))) {
    const kans=(player.get_gang_mianzi(h)||[]).filter(m=>{
      const type=meldName(m)==='暗杠'?4:6;
      const opt=list.find(o=>o.type===type),face=base(m[1]+m[0]);
      return opt && opt.combos.some(c=>c.length && c.every(t=>base(t)===face));
    });
    if(kans.length===1 && list.filter(o=>o.type===4||o.type===6).reduce((n,o)=>n+o.combos.length,0)===1)
      actions.set(42,{gang:kans[0]});
    // The native picker only recognizes two-tile chi/pon combinations. With
    // multiple candidate kans, retain the other legal plays instead of guessing.
  }
  return actions;
}
function chooseLegal(view,actions,score) {
  const mask=Uint8Array.from(view.mask,(v,i)=>+(v===1 && actions.has(i)));
  check(mask.some(Boolean),'模型动作和客户端选项没有交集');
  const values=score(view.obs,mask);
  check(values.length===46,'模型未返回 46 个动作分值');
  let best=-1;
  for(let i=0;i<values.length;i++) {
    if(!mask[i])continue;
    check(Number.isFinite(values[i]),'模型动作分值异常');
    if(best<0 || values[i]>values[best])best=i;
  }
  return actions.get(best);
}
// V4 uses row 27 for progress across an eight-hand game and separate rows
// for the actual round and seat winds. In tonpuu, East 4 is the scheduled end.
// On extension keep the native S1..S4 progression, just as W1..W4 in hanchan.
function eastProgress({obs},start,format) {
  if(format!=='east'||start.wind!==0)return;
  check(obs[25*34+27]===1 && obs[(19+start.dealer)*34]===1,'模型场风或局数不一致');
  for(let i=27*34;i<28*34;i++)check(Math.abs(obs[i]-start.dealer/7)<1e-6,'模型进度格式不符');
  obs.fill((4+start.dealer)/7,27*34,28*34);
}
function choose({events,me,player,format},Encoder,score) {
  const e=events.at(-1);
  check(e.op?.seat===me && e.op.list.length>0,'模型操作座位不符');
  const engine=new Encoder(me);
  try {
    const scores=observed(engine,me,events);
    const first=engine.state();
    verifyView(first,player,scores,me);
    eastProgress(first,events[0],format);
    const answer=chooseLegal(first,options(player,e,me),score);
    if(!answer.reach)return answer;
    // The first network action only announces reach. Re-encode the declaration
    // and let the same policy choose the actual discard in a second inference.
    check(engine.act({type:'reach',actor:me}),'模型不能选择立直舍牌');
    const second=engine.state();
    verifyView(second,player,scores,me);
    eastProgress(second,events[0],format);
    return chooseLegal(second,discardActions(player,e,true),score);
  } finally {engine.free()}
}
module.exports={choose,chooseLegal,options,discardActions,chiId,eastProgress};
