'use strict';
// A new encoder is built from the visible prefix for each prompt. In particular,
// neither payment data nor an opponent's concealed draw can enter the model.
const {requireThat:check,seat,tile}=require('../../lib/input');
const {handTiles}=require('../../lib/replay');
const suits='mpsz';
const rank=t=>+t[0]||5;
const base=t=>tile(t).replace('0','5');
const id=t=>tile(t)[0]==='0'?34+suits.indexOf(t[1]):9*suits.indexOf(t[1])+rank(t)-1;
function pai(t) {
  tile(t);
  if(t[1]==='z')return 'ESWNPFC'[rank(t)-1];
  return t[0]==='0'?'5'+t[1]+'r':t;
}
function observed(engine,me,events,n=4) {
  const start=events[0],dealer=seat(start.dealer),scores=start.scores.slice();
  check((n===3||n===4) && seat(me)<n && dealer<n && start.kind==='start' &&
    start.tiles.length===(dealer===me?14:13) && start.doras.length===1 &&
    scores.length===n,'模型起手信息不完整');
  const send=e=>engine.act(e);
  send({type:'start_game',id:seat(me)});
  const tehais=Array.from({length:4},(_,s)=>s===me?start.tiles.slice(0,13).map(pai):Array(13).fill('?'));
  // Akagi's v4 sanma ABI also expects four array entries. The padding
  // position is empty and never receives any action.
  send({type:'start_kyoku',bakaze:'ESWN'[seat(start.wind)],kyoku:dealer+1,oya:dealer,
    honba:start.honba,kyotaku:start.sticks,scores:n===3?[...scores,0]:scores.slice(),
    dora_marker:pai(start.doras[0]),tehais});
  let act=send({type:'tsumo',actor:dealer,pai:dealer===me?pai(start.tiles[13]):'?'});
  let indicators=start.doras,pending=null;
  const pons=new Map();
  for(const e of events.slice(1)) {
    const actor=seat(e.seat);
    check(actor<n,'模型座位超出人数');
    if(pending!==null) {
      send({type:'reach_accepted',actor:pending});
      scores[pending]-=1000;
      pending=null;
    }
    if(e.doras?.length) {
      check(e.doras.length<=5 && indicators.every((t,i)=>t===e.doras[i]),'模型宝牌序列不连续');
      for(const d of e.doras.slice(indicators.length))send({type:'dora',dora_marker:pai(d)});
      indicators=e.doras;
    }
    switch(e.kind) {
      case 'kita':
        check(n===3 && e.tile==='4z','拔北记录与牌桌不符');
        act=send({type:'nukidora',actor,pai:'N',tsumogiri:!!e.tsumogiri});
        break;
      case 'draw':
        act=send({type:'tsumo',actor,pai:actor===me?pai(e.tile):'?'});
        break;
      case 'discard':
        if(e.riichi) {
          send({type:'reach',actor});
          pending=actor; // the response to this discard precedes the point transfer
        }
        act=send({type:'dahai',actor,pai:pai(e.tile),tsumogiri:!!e.tsumogiri});
        break;
      case 'meld': {
        const k=e.froms.findIndex(s=>s!==actor);
        const type=['chi','pon','daiminkan'][e.type];
        check(type && e.tiles.length===(e.type===2?4:3) && e.tiles.length===e.froms.length &&
          k>=0 && e.froms.filter(s=>s!==actor).length===1,'模型副露信息不完整');
        if(type==='pon')pons.set(actor+base(e.tiles[k]),e.tiles.slice());
        act=send({type,actor,target:seat(e.froms[k]),pai:pai(e.tiles[k]),
          consumed:e.tiles.filter((_,i)=>i!==k).map(pai)});
        break;
      }
      case 'kan': {
        const t=base(e.tile),key=actor+t,pon=pons.get(key);
        const four=Array(4).fill(t);
        if(t[0]==='5' && t[1]!=='z')four[3]='0'+t[1];
        if(e.type===2 && pon) {
          for(const p of pon) {
            const i=four.indexOf(p);
            check(i!==-1,'模型加杠与明刻不符');
            four.splice(i,1);
          }
          check(four.length===1,'模型加杠张数不符');
          act=send({type:'kakan',actor,pai:pai(four[0]),consumed:pon.map(pai)});
          pons.delete(key);
        } else {
          check(e.type===3 && !pon,'模型杠牌来源不明');
          act=send({type:'ankan',actor,consumed:four.map(pai)});
        }
        break;
      }
      default: throw Error('非决策事件');
    }
  }
  check(act,'模型没有可响应的动作');
  return scores;
}
// Two independent representations must agree before an action can leave the module.
function verifyView({obs,mask},player,scores,me) {
  check(obs.length===1012*34 && mask.length===46 && mask.some(x=>x===1),'模型输入维度错误');
  const counts=new Uint8Array(34),red=[0,0,0];
  for(const p of handTiles(player.shoupai)) {
    const t=p[1]+p[0];
    counts[id(base(t))]++;
    if(t[0]==='0')red[id(t)-34]=1;
  }
  for(let k=0;k<34;k++)for(let r=0;r<4;r++)
    check(obs[r*34+k]===+(counts[k]>r),'模型手牌不一致');
  for(let k=0;k<3;k++)check(obs[(4+k)*34]===red[k],'模型赤牌不一致');
  for(let k=0;k<4;k++)check(Math.round(obs[(7+2*k)*34]*100000)===
    Math.min(100000,Math.max(0,scores[(me+k)%4])),'模型座次或分数不一致');
}
module.exports={observed,verifyView,base,rank,id,pai};
