'use strict';
const {requireThat:check}=require('../../lib/input');
const {tileName}=require('../../lib/replay');
const {base,id,pai}=require('../mortal/events');
const {view}=require('./view');

const labels=['过','打','','碰','暗杠','明杠','加杠','立直','自摸','荣和','九种九牌','拔北'];
const key=tiles=>tiles.slice().sort().join('|');

function request(v) {
  const {hand,legal,last:e,locked}=v;
  const options=e.op.list;
  const choices=type=>options.find(o=>o.type===type)?.combos||[];
  const allowed=new Set(),declare=new Set();
  if(legal.includes(1)) {
    const blocked=choices(1).flat().map(base),riichi=choices(7).flat().map(base);
    for(const t of hand) {
      if(blocked.includes(base(t)))continue;
      allowed.add(id(t));
      if(riichi.includes(base(t)))declare.add(id(t));
    }
  } else if(locked && e.kind==='draw')allowed.add(id(e.tile));
  if(declare.size)allowed.add(37);
  // At most one pon or kan candidate. The native sanma profile does not
  // open a combination chooser for ambiguous calls.
  if(choices(3).length===1)allowed.add(38);
  if(choices(4).length+choices(5).length+choices(6).length===1)allowed.add(39);
  // A simultaneous abort and North prompt does not have an unambiguous
  // button signature. Leave only direct legal discards in that case.
  if(legal.includes(11) && !legal.includes(10) && hand.includes('4z'))allowed.add(40);
  if(legal.includes(8)||legal.includes(9))allowed.add(41);
  if(legal.includes(10) && legal.length===2)allowed.add(42);
  if(['discard','kan','kita'].includes(e.kind))allowed.add(43);
  check(allowed.size>0,'三麻动作没有合法候选');
  return {...v.input,allowed:[...allowed],declare:[...declare]};
}

function action(v,result,ms=0) {
  const {me,hand,wind,last:e,legal,locked}=v;
  const {counts,red,move:m,reach}=result;
  check(counts.length===34 && counts.every((x,i)=>v.counts[i]===x) &&
    red.length===3 && red.every((x,i)=>v.red[i]===x),'三麻模型手牌不一致');
  check((m.actor===me || m.actor===undefined&&['none','ryukyoku'].includes(m.type)) &&
    (!reach||m.type==='dahai'),'三麻模型响应席位错误');
  const ownDraw=e.kind==='draw'||e.kind==='start';
  const plan={hand,wind,legal,ms,position:0,tile:'',name:'',own:[],combo:0,
    eventKind:e.kind,separate:ownDraw,forcedAfterPass:null,
    source:e.kind==='discard'?{seat:e.seat,tile:e.tile}:null};
  const sets=type=>e.op.list.find(o=>o.type===type)?.combos||[];
  let type;
  switch(m.type) {
    case 'dahai': {
      const tile=hand.find(t=>pai(t)===m.pai);
      check(tile && !sets(1).flat().some(t=>base(t)===base(tile)),'三麻舍牌不在合法牌内');
      if(locked && !legal.includes(1)) {
        check(e.kind==='draw' && e.tile===tile && !reach,'立直后摸切异常');
        type=0;
        plan.forcedAfterPass=tile;
        break;
      }
      type=reach?7:1;
      if(reach)check(sets(7).flat().some(t=>base(t)===base(tile)),'三麻立直候选不符');
      const i=e.kind==='draw' && m.tsumogiri ? hand.length-1 : hand.indexOf(tile);
      check(hand.length%3===2 && hand[i]===tile,'三麻舍牌位置不符');
      Object.assign(plan,{tile,position:i+1,name:tileName(tile[1]+tile[0])});
      break;
    }
    case 'none':
      check(!ownDraw && !legal.includes(1),'三麻舍牌时不能过');
      type=0;break;
    case 'pon':
    case 'daiminkan':
      type=m.type==='pon'?3:5;
      check(e.kind==='discard' && e.seat===m.target && pai(e.tile)===m.pai &&
        sets(type).length===1 && key(sets(type)[0].map(pai))===key(m.consumed),'三麻碰杠组合不符');
      plan.own=sets(type)[0];plan.combo=1;
      break;
    case 'ankan':
    case 'kakan': {
      type=m.type==='ankan'?4:6;
      const all=type===4?m.consumed:[...m.consumed,m.pai];
      check(sets(type).length===1 && key(sets(type)[0].map(pai))===key(all),'三麻杠牌不符');
      plan.own=sets(type)[0];plan.combo=1;
      break;
    }
    case 'hora':
      type=ownDraw?8:9;
      check(m.target===(ownDraw?me:e.seat),'三麻和牌来源不符');
      break;
    case 'ryukyoku':type=10;break;
    case 'nukidora':
      check(ownDraw && m.pai==='N' && hand.includes('4z'),'拔北来源不符');
      type=11;break;
    default:throw Error('未知三麻动作');
  }
  check(type===0?!legal.includes(1):legal.includes(type),'三麻模型选择了未提示的动作');
  return {...plan,type,action:labels[type],choices:sets(type)};
}

function next(turn,e,me) {
  check(e,'缺少三麻回执');
  const own=e.seat===me;
  switch(turn.type) {
    case 0:
      if(turn.forcedAfterPass) {
        check(own && e.kind==='discard' && e.tsumogiri && !e.riichi &&
          e.tile===turn.forcedAfterPass,'三麻立直后摸切不符');
        return '已跳过并自动摸切';
      }
      check((!own||e.kind==='draw') && !e.winners?.includes(me),'三麻跳过后出现意外动作');
      return e.kind==='draw'?'已跳过':'局面已推进';
    case 1:case 7:
      check(own && e.kind==='discard' && e.tile===turn.tile && e.riichi===(turn.type===7),
        '三麻实际舍牌或立直不符');break;
    case 3:case 5: {
      if(e.kind==='end'&&e.result==='win'&&e.winners.length&&!e.winners.includes(me))return '他家优先和牌';
      check(own && e.kind==='meld' && e.type===(turn.type===3?1:2) &&
        e.tiles.length===turn.own.length+1 && e.froms.length===e.tiles.length &&
        key(e.tiles.filter((t,i)=>e.froms[i]===me))===key(turn.own) &&
        e.tiles.some((t,i)=>t===turn.source.tile && e.froms[i]===turn.source.seat),
        '三麻实际碰杠与决策不一致');break;
    }
    case 4:case 6:
      check(own && e.kind==='kan' && e.type===(turn.type===4?3:2) &&
        base(e.tile)===base(turn.own[0]),'三麻实际开杠不符');break;
    case 8:case 9:
      check(e.kind==='end' && e.winners.includes(me),'三麻和牌未确认');break;
    case 10:check(e.kind==='end'&&e.result==='abort','三麻流局未确认');break;
    case 11:check(own && e.kind==='kita' && e.tile==='4z','三麻拔北未确认');break;
    default:throw Error('未知三麻回执');
  }
  return '已核对';
}

function decision(hand,infer) {
  const t=performance.now(),v=view(hand);
  const result=infer(request(v));
  return action(v,result,performance.now()-t);
}
module.exports={decision,request,action,next};
