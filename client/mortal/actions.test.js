'use strict';
// Only synthetic, single-prompt rule and transport checks. No account, history,
// mouse, network, actual games, or model-strength evaluations.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {decision,checkNext,Session}=require('../feed');
const {encoderModule}=require('./encoder');
const {observed,id,pai}=require('./events');
const {choose,chooseLegal}=require('./actions');
const {loadStrategy,checked}=require('./runtime');
const catalog=require('./catalog.json');
const home=path.resolve(__dirname,'../../artifacts/ranked-check');
const Encoder=encoderModule(checked(path.join(home,'mortal'),'encoder.wasm',catalog.runtime['encoder.wasm']));
const cmd=(type,...rows)=>({type,combos:rows.map(a=>a.split(' '))});
const op=(seat,...list)=>({seat,list,fixed:5000,extra:20000});
function initial(tiles,...moves){
  return {kind:'start',wind:0,dealer:0,honba:0,sticks:0,left:69,doras:['2z'],
    tiles:tiles.split(' '),scores:Array(4).fill(25000),op:moves.length?{...op(0,...moves),fixed:8000}:null};
}
function claim(hand,t,...moves){
  return [initial(hand),{kind:'discard',seat:0,tile:t,riichi:false,tsumogiri:false,doras:[],op:op(1,...moves)}];
}
function force(events,...ids){
  const me=events.at(-1).op.seat;
  const response=decision({me,events,format:'hanchan'},true,{choose:input=>choose(input,Encoder,(obs,mask)=>{
    const want=ids.shift();
    assert.ok(mask[want],'required '+want+' in '+[...mask.keys()].filter(i=>mask[i]));
    return Float32Array.from(mask,(legal,i)=>i===want?3:legal?1:-Infinity);
  })});
  assert.equal(ids.length,0);
  return response;
}
const reachHand='1m 2m 3m 4m 5m 6m 1s 2s 3s 6p 7p 8p 4z 2z';
const chiHand='3m 4m 5m 0m 6m 7m 2p 3p 4p 5p 6p 7p 2z';
test('v4 索引涵盖普通牌、字牌、赤五，且不混淆发白中',()=>{
  assert.deepEqual(['1m','1p','1s','1z','7z','0m','0p','0s'].map(id),[0,9,18,27,33,34,35,36]);
  assert.deepEqual(['0p','5p','1z','2z','3z','4z','5z','6z','7z'].map(pai),['5pr','5p','E','S','W','N','P','F','C']);
});
test('庄家起手排序、手切与立直第二次推理',()=>{
  const s=initial(reachHand,cmd(1),cmd(7,'2z','4z'));
  const a=force([s],37,id('2z'));
  assert.equal(a.type,7);assert.equal(a.tile,'2z');assert.equal(a.position,13);
  assert.equal(a.hand[12],'2z');
  const b=force([s],id('4z'));
  assert.equal(b.type,1);assert.equal(b.position,14);
});
test('三种吃牌方向映射到乱序候选，开门后必须过滤食替',()=>{
  const es=claim(chiHand,'5m',cmd(2,'4m 6m','6m 7m','3m 4m'),cmd(3,'5m 0m'));
  for(const [code,combo] of [[38,2],[39,1],[40,3]]) {
    const a=force(es,code);
    assert.equal(a.type,2);assert.equal(a.combo,combo);
    assert.deepEqual(a.own.slice().sort(),a.choices[combo-1].slice().sort());
  }
  assert.equal(force(es,41).type,3);
  assert.equal(force(es,45).type,0);
  const meld={kind:'meld',type:0,seat:1,froms:[1,1,0],tiles:['4m','6m','5m'],op:op(1,cmd(1,'5m'))};
  assert.equal(checkNext(force(es,39),meld,1),'已核对');
  const d=force([...es,meld],id('2z'));
  assert.equal(d.tile,'2z');assert.equal(d.hand.length,11);
  assert.throws(()=>force([...es,meld],id('0m')),/required/);
});
test('赤五的吃牌优先用赤牌，组合必须存在于界面',()=>{
  const es=claim(chiHand,'4m',cmd(2,'3m 5m','3m 0m'));
  const choice=force(es,39);
  assert.equal(choice.combo,2);assert.ok(choice.own.includes('0m'));
  es[1].op=op(1,cmd(2,'3m 5m'));
  assert.equal(force(es,39).combo,1);
});
test('可荣和、自摸、九种九牌的编码与回执',()=>{
  const noYaku=claim(reachHand.slice(0,-3),'4z',cmd(9));
  assert.throws(()=>force(noYaku,43),/没有可响应|交集/);
  const ron=claim('1m 2m 3m 4m 5m 6m 1s 2s 3s 1p 2p 3p 4z','4z',cmd(9));
  const r=force(ron,43);assert.equal(r.type,9);
  assert.equal(checkNext(r,{kind:'end',result:'win',winners:[1]},1),'已核对');
  const tsumo=initial(reachHand.slice(0,-2)+'4z',cmd(1),cmd(8));
  assert.equal(force([tsumo],43).type,8);
  const abort=initial('1m 9m 1p 9p 1s 9s 1z 2z 3z 4z 5z 2s 3s 4s',cmd(1),cmd(10));
  assert.equal(force([abort],44).type,10);
});
test('杠牌、赤五杠后摸牌、多杠候选与禁止误选',()=>{
  const h='1m 2m 3m 4m 5m 6m 7s 8s 9s 4z 5p 5p 5p 0p';
  const s=initial(h,cmd(1),cmd(4,'5p 5p 5p 0p'));
  assert.equal(force([s],42).type,4);
  const after=[s,{kind:'kan',seat:0,type:3,tile:'5p',doras:[]},
    {kind:'draw',seat:0,tile:'9m',left:68,doras:['2z','3z'],op:op(0,cmd(1))}];
  assert.equal(force(after,id('9m')).hand.length,11);
  const k=claim(h.slice(0,-3),'0p',cmd(5,'5p 5p 5p'),cmd(3,'5p 5p'));
  assert.equal(force(k,42).type,5);
  const both=initial('1m 1m 1m 1m 6m 6m 6m 6m 1s 2s 7s 7p 8p 9p',cmd(1),cmd(4,'1m 1m 1m 1m','6m 6m 6m 6m'));
  assert.throws(()=>force([both],42),/required/);
  assert.equal(force([both],id('7s')).tile,'7s');
});
test('加杠时依据明刻还原赤五，其他人摸牌始终遮蔽',()=>{
  const events=[initial(reachHand),{kind:'discard',seat:0,tile:'5p',riichi:true},
    {kind:'meld',type:1,seat:1,tiles:['5p','5p','5p'],froms:[1,1,0]},
    {kind:'draw',seat:2,tile:'6s',doras:[]},{kind:'kan',type:2,seat:1,tile:'5p'}];
  const sent=[];
  const scores=observed({act:e=>{sent.push(e);return true}},0,events);
  assert.deepEqual(scores,[24000,25000,25000,25000]);
  assert.equal(sent.at(-2).pai,'?');
  assert.equal(sent.at(-1).pai,'5pr');
  assert.deepEqual(sent.at(-1).consumed,['5p','5p','5p']);
  assert.equal(sent.findIndex(x=>x.type==='dahai')+1,sent.findIndex(x=>x.type==='reach_accepted'));
  assert.throws(()=>observed({act:()=>true},0,[...events,{kind:'end',scores:[0,0,0,0]}]));
});
test('无合法交集与非有限分值必须拒绝，不改用原策略',()=>{
  const m=new Uint8Array(46);m[45]=1;
  assert.throws(()=>chooseLegal({mask:m},new Map([[1,{}]]),()=>{}),/交集/);
  assert.throws(()=>chooseLegal({mask:m},new Map([[45,{}]]),()=>new Float32Array(46).fill(NaN)),/分值/);
  const turn={type:0,forcedAfterPass:'1m'};
  assert.throws(()=>checkNext(turn,{kind:'discard',seat:0,tile:'1p',tsumogiri:true},0),/摸切/);
  assert.match(checkNext(turn,{kind:'discard',seat:0,tile:'1m',tsumogiri:true},0),/自动摸切/);
});
test('模型决策只计算一次，F8 宿主反复查询不重选，提交后等待回执',()=>{
  const table={kind:'table',at:1200,me:0,count:4,fresh:true,format:'hanchan',rankedSouth:true};
  const start={...initial(reachHand,cmd(1),cmd(7,'2z','4z')),at:1600};
  const strategy=loadStrategy(home);
  try {
    assert.equal(strategy.id,'582500');
    let n=0;
    const session=new Session({since:1000,ranked:true,strategy:{label:strategy.label,choose:x=>{n++;return strategy.key.choose(x)}}});
    const frame=session.update([table,start],1700);
    assert.equal(frame.state,'turn',frame.reason);
    assert.ok([1,7].includes(frame.type));assert.equal(frame.hand[frame.position-1],frame.tile);
    assert.equal(session.update([table,start],1800).tile,frame.tile);
    session.submitted();
    assert.equal(session.update([table,start],1900).state,'pending');assert.equal(n,1);
    const next={kind:'discard',at:2000,seat:0,tile:frame.tile,riichi:frame.type===7,tsumogiri:false};
    assert.equal(session.update([table,start,next],2100).ack,'已核对');
  } finally {strategy.close()}
});
