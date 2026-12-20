'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {event}=require('../../lib/input');
const {boundary}=require('../match');
const {Session,sanmaTicket,rejoinTicket}=require('../feed');
const {view}=require('./view');
const {request,action,next}=require('./actions');

const ids=[50001,50002,50003],at=1790000000000;
const raw=()=>({seat_list:ids,players:ids.map(account_id=>({account_id})),robots:[],is_game_start:false,
  game_config:{category:2,meta:{mode_id:20},mode:{mode:12,ai:false,
    detail_rule:{init_point:0,fandian:0,dora_count:0,time_fixed:0,time_add:0}}}});
const parse=(x,n=3)=>event(JSON.stringify({time:new Date(at),level:'INFO',message:JSON.stringify(x)}),new Set([ids[0]]),n);
const table=()=>parse(raw());
const start=()=>({kind:'start',at:at+1,left:54,wind:0,dealer:0,honba:0,sticks:0,
  tiles:'1m 1m 2p 3p 4p 7s 8s 9s 1z 1z 1z 9m 9m 4z'.split(' '),scores:[35000,35000,35000],doras:['4p'],
  op:{seat:0,fixed:8000,extra:20000,list:[{type:1,combos:[]},{type:11,combos:[]}]}});
const north=()=>({kind:'kita',seat:0,tile:'4z',tsumogiri:true,doras:[],at:at+10});
const strategy={decision:hand=>{const v=view(hand);return action(v,{counts:v.counts,red:v.red,
  move:{type:'nukidora',pai:'N',actor:0},reach:false});},next};
const session=opts=>new Session({since:at-1000,ranked:true,format:'sanma',...opts},strategy);

test('三人南独立识别，不向四麻或其他房间开放',()=>{
  const t=table(),four=parse(raw(),4);
  assert.equal(t.silverSanma,true);
  assert.equal(t.me,0);
  assert.equal(four.rankedSouth,false);
  assert.equal(four.silverSanma,undefined);
  assert.equal(JSON.stringify(t).includes(String(ids[0])),false);
  for(const edit of [x=>x.game_config.meta.mode_id=19,x=>x.game_config.mode.mode=11,
    x=>x.game_config.mode.ai=true,x=>x.game_config.mode.detail_rule.init_point=25000,
    x=>x.players.pop(),x=>x.game_config.meta.contest_uid=1,x=>x.robots.push({}),
    x=>x.game_config.mode.detail_rule.fun_mode=1,x=>x.is_game_start=true]) {
    const data=raw();edit(data);
    assert.equal(session().update([parse(data)],at).state,'stop');
  }
  assert.equal(new Session({ranked:true,since:at-1}).update([t],at).state,'stop');
  assert.equal(new Session({format:'sanma',ranked:true,since:at-1}).update([t],at).state,'stop');
  for(const opt of [{resume:true},{rejoin:{}},{ranked:false},{format:'east'}])
    assert.equal(session(opt).update([t],at).state,'stop');
});
test('三麻续接只接同桌，跳过交接事件，不接受四麻凭据或已结束牌桌',()=>{
  const a=[table(),start()],rejoin=sanmaTicket(a);
  assert.deepEqual(Object.keys(rejoin).sort(),['at','opening','profile']);
  assert.throws(()=>rejoinTicket(a));
  assert.throws(()=>sanmaTicket([table(),{...start(),left:69}]));
  const resume=(r=rejoin)=>session({since:at+5,rejoin:r});
  const s=resume();
  assert.equal(s.update(a,at+6).state,'idle');
  assert.equal(s.update(a,at+7).state,'idle');
  assert.equal(s.update([...a,north()],at+12).state,'idle');
  assert.equal(s.update([...a,north(),{...table(),at:at+16}],at+20).state,'stop');
  for(const ticket of [{closed:true},{...rejoin,at:at-1},{...rejoin,opening:'0'.repeat(64)},
      {at:rejoin.at,opening:rejoin.opening},{...rejoin,profile:'silver-rejoin'}])
    assert.equal(resume(ticket).update(a,at+6).state,'stop');
  for(const rows of [[table(),{...start(),doras:['3s']}],[{...table(),me:1},start()],
      [table(),...a],[...a,{...table(),at:at+3}],
      [...a,{kind:'end',result:'win',winners:[0],scores:[83000,-13000,35000],at:at+3}]])
    assert.equal(resume().update(rows,at+6).state,'stop');
  assert.equal(resume().update(a,at+40001).state,'stop');
  assert.equal(new Session({ranked:true,since:at+5,rejoin}).update(a,at+6).state,'stop');
});
test('拔北只在三麻识别，核对补牌和手牌排序',()=>{
  const rec={seat:0,doras:[],zhenting:false,tingpais:[],moqie:true,tile_state:0};
  assert.equal(parse(rec).kind,'kita');
  assert.equal(parse(rec,4).kind,'unknown');
  assert.equal(parse({...rec,type:6}).kind,'unknown');
  const e={kind:'draw',seat:0,tile:'0p',left:53,at:at+30,doras:[],
    op:{seat:0,fixed:5000,extra:20000,list:[{type:1,combos:[]}]}};
  const v=view({me:0,events:[start(),north(),e]});
  assert.equal(v.hand.at(-1),'0p');
  assert.deepEqual(v.red,[false,true,false]);
  assert.equal(v.counts[30],0);
  assert.equal(v.input.events.find(x=>x.type==='nukidora').actor,0);
  assert.deepEqual(v.input.events[1].scores,[35000,35000,35000,0]);
  assert.throws(()=>view({me:0,events:[start(),north(),{...e,left:50}]}));
  assert.throws(()=>view({me:0,events:[start(),north(),{...e,tile:'8m'}]}));
  assert.throws(()=>view({me:0,events:[start(),north(),{...e,seat:3}]}));
});
test('只处理同一新桌，已提交拔北不重复操作，回执不符即停止',()=>{
  const a=[table(),start()],s=session();
  assert.equal(s.update(a,at+2).type,11);
  s.submitted();
  assert.equal(s.update(a,at+4).state,'pending');
  const b=s.update([...a,north()],at+11);
  assert.equal(b.ack,'已核对');
  assert.equal(b.state,'idle');
  assert.equal(s.update([...a,north(),{...table(),at:at+90}],at+91).state,'stop');
  const bad=session();
  bad.update(a,at+2);
  assert.equal(bad.update([...a,{...north(),kind:'discard'}],at+11).state,'stop');
  for(const data of [{left:69},{scores:[25000,25000,25000,25000]},{wind:1},{dealer:1}])
    assert.equal(session().update([table(),{...start(),...data}],at+2).state,'stop');
});
test('碰后不能拔北，立直和赤五按当前可选动作核对',()=>{
  const v=view({me:0,events:[start()]});
  assert.ok(request(v).allowed.includes(40));
  const w={...v,legal:[1],last:{...v.last,kind:'meld',op:{list:[{type:1,combos:[['1m']]}]}}};
  assert.ok(!request(w).allowed.includes(40));
  assert.ok(!request(w).allowed.includes(0));
  assert.throws(()=>action(w,{...v,move:{type:'nukidora',actor:0,pai:'N'}}));
  assert.throws(()=>action(v,{...v,red:[true,false,false],move:{type:'dahai',pai:'1m',actor:0}}));
  const s=start();s.tiles[13]='0p';s.op.list[1]={type:7,combos:[['5p']]};
  const r=view({me:0,events:[s]});
  assert.deepEqual(request(r).declare,[35]);
  const out=action(r,{...r,reach:true,move:{type:'dahai',actor:0,pai:'5pr'}});
  assert.equal(out.type,7);
  assert.equal(out.hand[out.position-1],'0p');
});
test('南三局四万点门槛、连庄、击飞和延长赛',()=>{
  const state=(wind,dealer,scores,winners=[1])=>boundary('sanma',{dealer,wind},{kind:'end',result:'win',scores,winners});
  assert.equal(state(1,1,[31000,43000,31000]),'open');
  assert.equal(state(1,2,[31000,39000,35000]),'open');
  assert.equal(state(1,2,[33000,40000,32000]),'final');
  assert.equal(state(1,2,[30000,30000,45000],[2]),'possible');
  assert.equal(state(1,2,[45000,30000,30000],[2]),'open');
  assert.equal(state(0,0,[-100,55100,50000]),'final');
  assert.equal(state(2,1,[30000,41000,34000]),'possible');
});
