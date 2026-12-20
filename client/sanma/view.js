'use strict';

const {requireThat:check}=require('../../lib/input');
const {base,id,observed}=require('../mortal/events');
const order=t=>'mpsz'.indexOf(t[1])*20+(t[0]==='0'?9:2*Number(t[0]));
const valid=t=>typeof t==='string' && /^(?:[19]m|[0-9][ps]|[1-7]z)$/.test(t);
const seated=s=>Number.isInteger(s)&&s>=0&&s<3;
const sort=a=>a.sort((a,b)=>order(a)-order(b));

// Recreate the physical row independently of the policy encoder. Opponents'
// hidden tiles must be absent. Respect the separate draw and red fives.
function view({me,events}) {
  const start=events[0],last=events.at(-1);
  check(seated(me) && start?.kind==='start' && seated(start.dealer) && seated(start.wind) &&
    start.left===54 && start.scores.length===3 && start.scores.every(v=>Number.isSafeInteger(v)&&v>=0) &&
    start.scores.reduce((a,b)=>a+b,0)+1000*start.sticks===105000 &&
    start.tiles.length===(me===start.dealer?14:13),'三麻起手不符');
  const counts=Array(34).fill(0),red=Array(3).fill(false);
  const hand=[];
  let left=54,open=0,locked=false;
  function add(t) {
    check(valid(t),'非三麻牌');
    const index=id(base(t)),r=id(t)-34;
    check(++counts[index]<=4 && (r<0||!red[r]),'手牌张数不符');
    if(r>=0)red[r]=true;
    hand.push(t);
  }
  function remove(t) {
    const index=hand.indexOf(t);
    check(index>=0,'手牌中未找到操作用牌');
    hand.splice(index,1);
    counts[id(base(t))]--;
    if(id(t)>=34)red[id(t)-34]=false;
  }
  start.tiles.forEach(add);
  sort(hand);
  for(const ev of events) {
    check(ev.doras?.every(valid) && ev.doras.length<=5,'三麻宝牌异常');
    if(ev.op)check(ev.op.seat===me && ev.op.list.every(o=>o.type!==2 && o.combos.flat().every(valid)),
      '三麻操作来源或用牌错误');
    if(ev===start)continue;
    const own=ev.seat===me;
    check(seated(ev.seat),'三麻座位错误');
    switch(ev.kind) {
      case 'draw':
        check(--left===ev.left && left>=0 && (own?valid(ev.tile):ev.tile===null),'三麻摸牌序列中断');
        if(own) {
          check(hand.length===13-open*3,'摸牌前手牌数不符');
          add(ev.tile);
        }
        break;
      case 'discard':
      case 'kita':
        check(valid(ev.tile) && (ev.kind!=='kita'||ev.tile==='4z'),'三麻舍牌或拔北异常');
        if(own) {
          check(hand.length===14-open*3,'舍牌前手牌数不符');
          if(ev.riichi)locked=true;
          remove(ev.tile);
          sort(hand);
        }
        break;
      case 'meld': {
        check([1,2].includes(ev.type) && ev.tiles.length===ev.type+2 &&
          ev.tiles.every(t=>valid(t)&&base(t)===base(ev.tiles[0])) &&
          ev.froms.every(seated) && ev.froms.length===ev.tiles.length &&
          ev.froms.filter(s=>s!==ev.seat).length===1,'三麻碰杠信息不符');
        if(own) {
          check(hand.length===13-open*3 && !locked,'副露前手牌不符');
          ev.tiles.forEach((t,i)=>{if(ev.froms[i]===me)remove(t)});
          open++;
        }
        break;
      }
      case 'kan': {
        check([2,3].includes(ev.type)&&valid(ev.tile),'三麻杠牌异常');
        if(own) {
          check(hand.length===14-open*3,'开杠前手牌数不符');
          const parts=hand.filter(t=>base(t)===base(ev.tile));
          check(parts.length===(ev.type===2?1:4),'三麻加杠或暗杠不符');
          parts.forEach(remove);
          if(ev.type===3)open++;
          sort(hand);
        }
        break;
      }
      default:throw Error('三麻事件不能用于决策');
    }
  }
  const own=last.kind==='start'?start.dealer===me:last.seat===me;
  check(last.op?.seat===me && last.op.list.length && open<=4 &&
    hand.length===(own?14:13)-open*3,'选项与三麻手牌不符');
  const legal=last.op.list.map(o=>o.type);
  check(new Set(legal).size===legal.length && legal.every(n=>
    (own?last.kind==='meld'?[1]:[1,4,6,7,8,10,11]:last.kind==='discard'?[3,5,9]:[9]).includes(n)),
    '三麻动作不符');
  const msgs=[];
  const scores=observed({act(event){msgs.push(event);return true}},me,events,3);
  return {me,hand,legal,locked,counts,red,scores,last,wind:'东南西'[(me+3-start.dealer)%3],
    input:{me,events:msgs}};
}

module.exports={view,valid,seated,sort};
