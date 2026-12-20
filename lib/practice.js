'use strict';

const M = require('@kobalab/majiang-core');
const {classes,rules} = require('./engine');
const {Ranked,shape}=require('./ranked');
const {records,source,seat,requireThat:check} = require('./input');
const {handTiles,meldTiles,meldName,tileName,normalize} = require('./replay');
const {WINDS} = require('./config');
const swap = t=>t[1]+t[0];
const relative = (s,base)=>(seat(s)+4-seat(base))%4;

// One read of a local table log. No request to the game, plugin or server.
// A table switch, a reconnect, or an unreadable record invalidates the hand.
function scanTable(events,ranked=false,format='hanchan') {
  let table=null,hand=null,hands=[],last=[];
  for (const e of events) {
    if (e.kind==='table') {
      const matches=format==='east'?e.silverEast===true:e.rankedSouth===true;
      table=e.fresh && (ranked ? matches : e.practice) ? e : null;
      hand=null;hands=[];
    }
    else if (e.kind==='sync'||e.kind==='broken'||e.kind==='unknown') {
      table=null;hand=null;
    }
    else if (table && e.kind==='start') {
      // A missing settlement breaks continuity. Do not stitch the hands
      // on either side of it together into one report.
      if (hand) hands=[];
      hand={me:table.me,format:table.format||'hand',events:[e]};
    }
    else if (hand) {
      hand.events.push(e);
      if (e.kind==='end') {hands.push(hand);last=hands;hand=null;}
    }
  }
  return {hand,completed:last};
}
function scanPractice(events) {return scanTable(events,false);}
function lastPractice(events,completed) {
  const s=scanPractice(events);
  return completed?s.completed.at(-1)||null:s.hand;
}
function findMatch() {
  const s=source();
  for (const file of s.files().reverse()) {
    const {completed}=scanPractice(records(file,s.ids));
    if (completed.length) return completed;
  }
  throw Error('找不到完整的四麻练习记录');
}
function findPractice(completed=true) {
  if (completed) return findMatch().at(-1);
  const s=source(),file=s.files().at(-1);
  const hand=file && lastPractice(records(file,s.ids),false);
  if (!hand) throw Error('当前没有可核对的四麻人机局');
  return hand;
}

function meld(e) {
  const {seat:who,tiles,froms}=e;
  check(tiles.length===froms.length && [3,4].includes(tiles.length),'副露张数异常');
  const source=froms.findIndex(s=>s!==who);
  check(source>=0 && froms.filter(s=>s!==who).length===1 &&
    tiles.every(t=>t[1]===tiles[0][1]),'副露来源异常');
  const suit=tiles[0][1];
  const rel=['','+','=','-'][relative(froms[source],who)];
  const raw=suit+tiles.filter((_,i)=>i!==source).map(t=>t[0]).join('')+tiles[source][0]+rel;
  const m=M.Shoupai.valid_mianzi(raw);
  check(m,'副露牌型无法还原');
  return m;
}

function kan(e,b,l) {
  const p=swap(e.tile),s=p[0],hand=b.shoupai[l];
  const pon=hand._fulou.find(m=>/^[mpsz]\d{3}[+=-]$/.test(m)&&normalize(m)===normalize(p));
  if (pon) {
    const isRed=p[1]==='0' || (p[1]==='5' && hand._bingpai[s][0]>0);
    return pon+(isRed?'0':p[1]);
  }
  const tiles=p[1]==='0'||p[1]==='5'&&s!=='z'?'5550':p[1].repeat(4);
  const m=M.Shoupai.valid_mianzi(s+tiles);
  check(m,'无法还原暗杠');
  return m;
}

function decide(answer,op,player,kind,metrics=false,classic=player instanceof Ranked) {
  const legal=op.list.map(o=>o.type);
  const hand=handTiles(player.shoupai);
  const data={hand:hand.map(swap),action:'过',legal};
  let type=0;
  if (answer.hule) {
    type=['start','draw'].includes(kind)?8:9;data.action=type===8?'自摸':'荣和';
  }
  else if (answer.dapai) {
    const p=answer.dapai.slice(0,2), riichi=answer.dapai.endsWith('*'), moqie=answer.dapai.includes('_');
    type=riichi?7:1;
    const i=moqie ? hand.length-1 : hand.indexOf(p);
    check(i>=0 && hand[i]===p,'舍牌不在手中');
    if (riichi) check(op.list.some(o=>o.type===7 && o.combos.some(a=>a.some(t=>normalize(swap(t))===normalize(p)))),'立直候选不匹配');
    const after=player.shoupai.clone().dapai(answer.dapai);
    const distance=classic ? h=>shape(h,player._suanpai._paishu):M.Util.xiangting;
    Object.assign(data,{action:riichi?'立直':'打',tile:swap(p),name:tileName(p),position:i+1,
      fromDraw:moqie,shanten:distance(after)});
    if (metrics) {
      const seen=player._suanpai;
      const danger=seen?.suan_weixian_all?.(player.shoupai._bingpai);
      const risk=danger?.(p);
      if (Number.isFinite(risk)) data.risk=Number(risk.toFixed(2));
      if (seen?._paishu) {
        const live=(M.Util.tingpai(after,distance)||[]).map(t=>[t,seen._paishu[t[0]][t[1]]]);
        check(live.every(([,n])=>Number.isInteger(n)&&n>=0&&n<=4),'可见牌数异常');
        data.outs=live.filter(([,n])=>n>0).map(([t,n])=>({name:tileName(t),n}));
      }
    }
  }
  else if (answer.fulou || answer.gang) {
    const m=answer.fulou || answer.gang, name=meldName(m);
    type=({'吃':2,'碰':3,'暗杠':4,'明杠':5,'加杠':6})[name];
    const own=meldTiles(m).filter(x=>!x.claimed).map(x=>swap(x.tile));
    let combo;
    if (answer.fulou) {
      const list=op.list.find(o=>o.type===type)?.combos||[];
      const key=a=>a.slice().sort().join('|');
      combo=list.findIndex(a=>key(a)===key(own));
      check(combo>=0,'鸣牌组合不在当前候选内');
    }
    Object.assign(data,{action:name,meld:m,own,combo:combo==null?undefined:combo+1});
  }
  else if (answer.daopai && legal.includes(10)) {type=10;data.action='九种九牌';}
  check(type?legal.includes(type):!legal.includes(1),'本地策略与当前允许动作不符');
  return data;
}
function actual(next,me,kind,legal,player) {
  if (!next) return null;
  if (next.kind==='end'&&next.winners.includes(me)) return {action:['start','draw'].includes(kind)?'自摸':'荣和'};
  if (next.kind==='end' && next.result==='abort' && legal.includes(10) &&
    ['start','draw'].includes(kind)) return {action:'九种九牌'};
  if (next.seat===me && next.kind==='discard')return {action:next.riichi?'立直':'打',tile:next.tile};
  if (next.seat===me && next.kind==='meld') {
    const m=meld(next);return {action:meldName(m),meld:m};
  }
  if (next.seat===me && next.kind==='kan') {
    const m=kan(next,player.model,player._menfeng);
    return {action:meldName(m),meld:m};
  }
  // An opponent's higher-priority call may cancel a pending choice. The
  // next record alone cannot prove that the local seat clicked pass.
  if (next.kind!=='draw') return null;
  return {action:'过'};
}

function evaluate({events,me,format='hand'},key='full',onlyLast=false,metrics=false) {
  const external=typeof key?.choose==='function';
  const mixed=key?.id==='mix50' && typeof key.select==='function';
  check(mixed||external||key==='ranked'||Object.hasOwn(classes,key),'未知策略');
  // Ranked is the same board tracker with the original discard policy.
  // On network turns advance the board without invoking its policy callback.
  const Bot=mixed||key==='ranked'?Ranked:external?classes.full:classes[key];
  const player=new Bot(), start=events[0], dealer=seat(start.dealer), mine=relative(me,dealer);
  check(start.kind==='start' && start.scores.length===4 && start.scores.every(Number.isInteger) &&
    start.doras.length===1 && start.tiles.length===(mine===0?14:13) && start.left===69,'练习起手信息不完整');
  const list=[];
  const own=new M.Shoupai(start.tiles.slice(0,13).map(swap));
  const hands=['','','',''];hands[mine]=own.toString();
  player.action({kaiju:{id:me,rule:rules(format),qijia:0,player:['A','B','C','D'],title:'本地检查'}});
  player.action({qipai:{zhuangfeng:seat(start.wind),jushu:dealer,changbang:start.honba,lizhibang:start.sticks,
    defen:hands.map((_,l)=>start.scores[(dealer+l)%4]),baopai:swap(start.doras[0]),shoupai:hands}});
  let rinshan=false, indicators=start.doras.slice();
  function apply(i,msg){
    const e=events[i], op=e.op;
    // After riichi, the client can emit an empty operation for a forced
    // draw-and-discard. It isn't a decision and must not be scored as one.
    if (!op || (op.list.length===0 && e.kind==='draw' && e.seat===me && op.seat===me &&
        events.slice(0,i).some(v=>v.kind==='discard' && v.seat===me && v.riichi)) ||
        (onlyLast && i!==events.length-1)){player.action(msg);return;}
    check(op.seat===me && op.list.length,'操作座位不一致');
    let answer;
    const startTime=performance.now();
    // Choosing a chi/pon and discarding after that call are one plan.
    // A view may contain future events in a review, so only address its prefix.
    const linked=e.kind==='meld' && e.seat===me && e.tiles.length===3 &&
      events[i-1]?.kind==='discard' && events[i-1].op?.seat===me;
    const policy=mixed?key.select(start,me,linked?i-1:i):key;
    if(mixed)check(policy==='ranked'||policy===key.model && typeof policy?.choose==='function','混合策略分支无效');
    if(typeof policy?.choose==='function') {
      player.action(msg);
      answer=policy.choose({me,events:events.slice(0,i+1),player,format});
    }
    else player.action(msg,a=>{answer=a||{};});
    const ms=Math.round((performance.now()-startTime)*100)/100;
    check(answer,'决策未返回');
    const decision=decide(answer,op,player,e.kind,metrics,policy==='ranked');
    if(mixed)decision.branch=policy==='ranked'?'原版':policy.id;
    const played=actual(events[i+1],me,e.kind,decision.legal,player);
    const match=played && decision.action===played.action && decision.tile===played.tile && decision.meld===played.meld;
    list.push({event:i,ms,...decision,played,match});
  }
  apply(0,{zimo:{l:0,p:mine===0?swap(start.tiles[13]):''}});
  for (let i=1;i<events.length;i++){
    const e=events[i];
    if (e.kind==='end') break;
    const l=relative(e.seat,dealer);
    if(e.doras?.length) {
      check(e.doras.length>=indicators.length && e.doras.length<=5 &&
        indicators.every((p,j)=>p===e.doras[j]),'宝牌指示序列不连续');
      for(const t of e.doras.slice(indicators.length))player.action({kaigang:{baopai:swap(t)}});
      indicators=e.doras.slice();
    }
    if(e.kind==='draw'){
      check(e.left===player.shan.paishu-1 && (e.seat!==me||e.tile),'摸牌记录不完整');
      apply(i,{[rinshan?'gangzimo':'zimo']:{l,p:e.seat===me?swap(e.tile):''}});
      rinshan=false;
    } else if(e.kind==='discard'){
      apply(i,{dapai:{l,p:swap(e.tile)+(e.tsumogiri?'_':'')+(e.riichi?'*':'')}});
    } else if(e.kind==='meld'){
      const m=meld(e);rinshan=e.tiles.length===4;
      apply(i,{fulou:{l,m}});
    } else if(e.kind==='kan'){
      apply(i,{gang:{l,m:kan(e,player.model,l)}});rinshan=true;
    } else throw Error('存在无法处理的牌谱事件');
  }
  return {wind:WINDS[mine],decisions:list};
}
// At the first decision the auto-sort setting in the practice client sorts
// all 14 dealer tiles, including the extra one, across the gap. The native
// engine instead leaves the physical draw last. Keep its state untouched.
function practiceDisplay(decision,firstDealer) {
  if (!firstDealer || decision.hand.length!==14) return decision;
  const value=t=>'mpsz'.indexOf(t[1])*20+(t[0]==='0'?9:Number(t[0])*2);
  const hand=decision.hand.slice().sort((a,b)=>value(a)-value(b));
  const position=decision.tile?hand.indexOf(decision.tile)+1:undefined;
  return {...decision,hand,position,opening:true};
}
function current(key='full') {
  const hand=findPractice(false);
  const e=hand.events.at(-1);
  check(e.op?.seat===hand.me && e.op.list.length,'当前没有待处理的选项');
  const age=Date.now()-e.at;
  check(Number.isFinite(age) && age>=-2000 && age<=Math.min(300000,e.op.fixed+e.op.extra),'记录过期');
  const {wind,decisions}=evaluate(hand,key,true);
  const decision=decisions.at(-1);
  check(decision,'尚未轮到本家');
  return {wind,...practiceDisplay(decision,e.kind==='start' && wind==='东')};
}
module.exports={scanTable,scanPractice,lastPractice,findMatch,findPractice,evaluate,current,meld,kan,decide,practiceDisplay};
