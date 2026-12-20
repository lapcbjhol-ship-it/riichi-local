'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {inspectTable}=require('../lib/input');
const {scanTable,scanPractice}=require('../lib/practice');
const {Session,rejoinTicket}=require('./feed');
const M=require('@kobalab/majiang-core');
const {blocked,shape,fallback}=require('../lib/ranked');
test('国士缺一张已全见的幺九才放弃该路线，保留形式听牌与合法和牌',()=>{
  const h=M.Shoupai.fromString('m1069p19s1z122356');
  const left=Object.fromEntries(['m','p','s','z'].map(s=>[s,Array(10).fill(1)]));
  assert.equal(M.Util.xiangting(h),2);
  left.m[9]=0;
  assert.equal(blocked(h,left),false);
  assert.equal(shape(h,left),2);
  left.s[9]=0;
  assert.equal(blocked(h,left),true);
  assert.equal(shape(h,left),5);
  const tenpai=M.Shoupai.fromString('m19p19s1z11234567');
  assert.equal(blocked(tenpai,left),false);
  assert.equal(shape(tenpai,left),0);
  assert.equal(shape(tenpai.clone().zimo('s9'),left),-1);
  const ordinary=M.Shoupai.fromString('m123p123s345z1166');
  assert.equal(blocked(ordinary,left),false);
});
test('国士已断时在可选牌中兼顾安全，不动可行国士、立直或受限选项',()=>{
  const h=M.Shoupai.fromString('m1069p19s1z122356m3');
  const left=Object.fromEntries(['m','p','s','z'].map(s=>[s,Array(10).fill(1)]));
  const p={_menfeng:0,shoupai:h,get_dapai:()=>['m3_','z5','m6'],
    model:{he:Array.from({length:4},()=>({_pai:[]})),shoupai:[h,{_fulou:['z555-','m777-']},{_fulou:[]},{_fulou:[]}]},
    _suanpai:{_paishu:left,suan_weixian_all:()=>null,suan_weixian:t=>t==='z5'?0:20,paijia:()=>1},
    shan:{paishu:25}};
  assert.equal(fallback(p,'m3_'),'m3_');
  left.s[9]=0;
  assert.equal(fallback(p,'m3_'),'z5');
  p._suanpai.suan_weixian_all=()=>t=>t==='m6'?0:15;
  assert.equal(fallback(p,'m3_'),'m6');
  p._suanpai.suan_weixian_all=()=>()=>0;
  assert.equal(fallback(p,'m3_'),'m3_');
  p._suanpai.suan_weixian_all=()=>null;
  p.get_dapai=()=>['m3_'];
  assert.equal(fallback(p,'m3_'),'m3_');
  assert.equal(fallback(p,'m3_*'),'m3_*');
  assert.equal(h.toString(),'m1069p19s1z122356m3');
});

const ids=new Set([50111]);
function room() {
  const seats=[50111,50222,50333,50444];
  return {seat_list:seats,players:seats.slice().reverse().map(account_id=>({account_id,nickname:'PRIVATE'})),
    robots:[],is_game_start:false,game_config:{category:2,meta:{room_id:0,contest_uid:0,mode_id:6},
    mode:{ai:false,mode:2,extendinfo:'',detail_rule:{init_point:0,fandian:0,time_fixed:0,time_add:0,dora_count:0}}}};
}
const read=(r=room(),accounts=ids)=>({...inspectTable(r,accounts),at:1500});
const session=(options={})=>new Session({ranked:true,since:1000,...options});
const start={kind:'start',wind:0,dealer:0,honba:0,sticks:0,left:69,at:8000,
  scores:[25000,25000,25000,25000],doras:['1p'],
  tiles:'1m 2m 3m 4m 5m 6m 1s 2s 3s 6p 7p 8p 4z 4z'.split(' '),
  op:{seat:0,fixed:8000,extra:20000,list:[{type:1,combos:[]},{type:8,combos:[]}]}};
const end={kind:'end',at:16000,result:'win',winners:[0],scores:[121000,-7000,-7000,-7000]};

test('指定银之间南场续接仅接受同桌后续新操作，交接时不重复点击',()=>{
  const a=[read(),start];
  const rejoin=rejoinTicket(a);
  const s=session({since:8050,rejoin});
  assert.equal(s.update(a,8100).state,'idle');
  assert.equal(s.update(a,8200).state,'idle');
  const d={kind:'discard',at:8400,seat:0,tile:'4z',riichi:false,tsumogiri:true};
  assert.equal(s.update([...a,d],8500).state,'idle');
  const finish=s.update([...a,d,end],16100);
  assert.equal(finish.state,'done');
  assert.equal(s.update([...a,d,end,{...read(),at:17000}],17100),finish);
  const fresh=session({since:8050,rejoin});
  assert.equal(fresh.update(a,8100).state,'idle');
  const next={...start,at:18000,dealer:0,honba:1};
  const draw={kind:'end',at:16500,result:'draw',tenpai:[true,true,true,true],scores:start.scores,winners:[]};
  const turn=fresh.update([...a,d,draw,next],18100);
  assert.equal(turn.state,'turn');
  assert.equal(turn.type,8);
  assert.equal(turn.index,4);
});
test('银之间续接拒绝错桌、过期、重连、缺失起手、已结算与其他模式',()=>{
  const a=[read(),start];
  const ticket=rejoinTicket(a);
  const s=(opt={})=>session({since:8050,rejoin:ticket,...opt});
  for(const t of [{...read(),fresh:false},{...read(),at:1499},{...read(),silverSouth:false},
      {...read(),me:-1},{...read(),practice:true},{...read(),rankedSouth:false}])
    assert.equal(s().update([t,start],8200).state,'stop');
  const other=room();other.game_config.meta.mode_id=9;
  assert.equal(read(other).silverSouth,false);
  for(const events of [[],[read()],[read(),read(),start],[read(other),start],
      [read(),{...start,wind:1}],[...a,end],[...a,{...read(),at:16000}]])
    assert.equal(s().update(events,17000).state,'stop');
  for(const opt of [{ranked:false},{format:'east'},{resume:true},{rejoin:{...ticket,at:1499}},
      {rejoin:{...ticket,at:'1500'}},{rejoin:{...ticket,opening:'wrong'}}])
    assert.equal(s(opt).update(a,8200).state,'stop');
  assert.equal(s().update([{...read(),me:2},start],8200).state,'stop');
  assert.equal(s().update([read(),{...start,doras:['3m']}],8200).state,'stop');
  assert.equal(s().update(a,48000).state,'stop');
  const old=s();old.update(a,8100);
  assert.equal(old.update([...a,{...read(),at:8500}],8800).state,'stop');
  const edited=s();edited.update(a,8100);
  assert.equal(edited.update([read(),{...start,left:66}],8500).state,'stop');
});

test('吃牌二次选择不明确后只等下一条记录，超时自然摸牌时恢复，禁止重复点击',()=>{
  const table={...read(),me:1};
  const open={...start,op:null,
    tiles:'2m 3m 4m 2p 3p 9p 0s 5s 6s 8s 5z 5z 5z'.split(' ')};
  const chi={kind:'discard',at:9000,seat:0,tile:'7s',riichi:false,tsumogiri:false,
    op:{seat:1,fixed:5000,extra:20000,list:[{type:2,combos:[['0s','6s'],['5s','6s'],['6s','8s']]}]}};
  const a=[table,open,chi];
  const draw={kind:'draw',at:34584,seat:1,left:68,tile:'1z',
    op:{seat:1,fixed:5000,extra:0,list:[{type:1,combos:[]}]}};
  function setup() {
    const s=session(),f=s.update(a,10000);
    assert.equal(f.type,2);
    assert.equal(f.combo,3);
    s.waitForChi();
    assert.throws(()=>s.waitForChi());
    assert.throws(()=>s.submitted());
    for(const at of [12450,33300,34400]){
      const waiting=s.update(a,at);
      assert.equal(waiting.state,'pending');
      assert.equal(waiting.type,undefined);
    }
    return s;
  }
  const s=setup(),resume=s.update([...a,draw],34600);
  assert.equal(resume.state,'turn');
  assert.equal(resume.index,3);
  assert.equal(resume.type,1);
  assert.match(resume.ack,/超时后摸牌/);
  assert.equal(resume.remaining,4984);
  assert.throws(()=>s.waitForChi());
  s.submitted();
  assert.equal(s.update([...a,draw],34800).state,'pending');
  const pon={kind:'meld',at:34584,seat:2,tiles:['7s','7s','7s'],froms:[0,2,2]};
  assert.equal(setup().update([...a,pon],34600).ack,'他家优先碰杠');
  const unexpected={kind:'meld',at:34584,seat:1,tiles:['7s','6s','8s'],froms:[0,1,1]};
  for(const extra of [unexpected,{...draw,at:19500},{...draw,seat:0},{...draw,op:null},
                     {kind:'sync',at:34584},{...table,at:34584}]) {
    assert.equal(setup().update([...a,extra],34600).state,'stop');
  }
  assert.equal(setup().update(a,45000).state,'stop');
  const plain=session();
  assert.throws(()=>plain.waitForChi());
  assert.equal(plain.update(a,10000).state,'turn');
  plain.submitted();
  assert.throws(()=>plain.waitForChi());
  assert.equal(plain.update([...a,draw],34600).state,'stop');
});

test('段位场四人南允许座位顺序与资料顺序不同，练习版保持独立',()=>{
  const table=read(),events=[table,start,end];
  assert.equal(table.rankedSouth,true);assert.equal(table.practice,false);
  assert.doesNotMatch(JSON.stringify(table),/50111|50222|PRIVATE|account_id|mode_id/);
  assert.equal(new Session({since:1000}).update([table],2000).state,'stop');
  assert.equal(session().update([{...table,practice:true,rankedSouth:false,trainingClock:true}],2000).state,'stop');
  assert.equal(scanPractice(events).completed.length,0);
  assert.equal(scanTable(events,true).completed.length,1);
  const r=room();r.game_config.meta.mode_id=3;
  assert.equal(session().update([read(r)],2000).state,'settling');
  assert.equal(session().update([read(room(),new Set())],2000).state,'stop');
  assert.equal(session().update([read(room(),new Set([50111,50222]))],2000).state,'stop');
});

test('段位四人南拒绝东风、三麻、比赛、友人桌、重连和资料冲突，拒绝后一律退出',()=>{
  for(const edit of [
    t=>t.game_config.mode.mode=1,t=>t.game_config.mode.mode=12,t=>t.game_config.category=1,
    t=>t.game_config.category=4,t=>t.game_config.meta.room_id=1,t=>t.game_config.meta.contest_uid=1,
    t=>t.game_config.meta.mode_id=0,t=>t.game_config.mode.extendinfo='custom',
    t=>t.game_config.mode.ai=true,t=>t.robots.push({account_id:50222}),t=>t.seat_list.pop(),
    t=>t.seat_list[1]=t.seat_list[2],t=>t.players[1]=t.players[0],t=>t.players[1].account_id=55555,
    t=>t.players.shift(),t=>t.game_config.mode.detail_rule.foo_mode=true,
    t=>t.game_config.mode.detail_rule.init_point=35000,t=>t.game_config.mode.detail_rule.time_fixed=300,
    t=>t.is_game_start=true,t=>delete t.is_game_start]) {
    const t=room();edit(t);
    const s=session();
    assert.equal(s.update([read(t)],2000).state,'stop',String(edit));
    assert.equal(s.update([read(),start],8100).state,'stop');
  }
  assert.equal(session({resume:true}).update([read(),start],8100).state,'stop');
  assert.equal(session({format:'hand'}).update([read(),start],8100).state,'stop');
  assert.equal(session({since:7500}).update([read(),start],8100).state,'wait');
  assert.equal(session().update([read(),start,{kind:'sync',at:8100}],8100).state,'stop');
  assert.equal(session().update([read(),{...read(),at:2000}],2100).state,'stop');
});

test('庄家开局 8 秒和普通 5 秒分别计时，剩余长考为零也要预留点击时间',()=>{
  const table=read();
  const decision=(age,patch={},event=start)=>session().update([table,{...event,op:{...event.op,...patch}}],event.at+age);
  assert.equal(decision(7000).remaining,21000);
  assert.equal(decision(7149,{extra:0}).remaining,851);
  assert.equal(decision(7150,{extra:0}).state,'stop');
  assert.equal(decision(27150).state,'stop');
  for(const patch of [{fixed:5000},{fixed:300000},{seat:1},{extra:21000},{extra:-1},{extra:0.1},{extra:NaN}])
    assert.equal(decision(100,patch).state,'stop');
  const open={...start,dealer:0,tiles:start.tiles.slice(0,-1),op:null};
  const other={...table,me:1};
  const discard={kind:'discard',at:8500,seat:0,tile:'2z',riichi:false,tsumogiri:false};
  const draw={kind:'draw',at:9000,seat:1,tile:'4z',left:68,op:{...start.op,seat:1,fixed:5000,extra:0}};
  const stream=[other,open,discard,draw];
  assert.equal(session().update(stream,13149).remaining,851);
  assert.equal(session().update(stream,13150).state,'stop');
  assert.equal(session().update([...stream.slice(0,-1),{...draw,op:{...draw.op,fixed:8000}}],9100).state,'stop');
});

test('完整操作提交后不再输出同巡目标，可等其他席回应，回执仍需核对',()=>{
  const s=session(),events=[read(),{...start,op:{...start.op,extra:0}}];
  assert.throws(()=>s.submitted());
  assert.equal(s.update(events,8500).state,'turn');s.submitted();
  assert.throws(()=>s.submitted());
  for(const at of [9600,17200,28500]) {
    const after=s.update(events,at);
    assert.equal(after.state,'pending');assert.equal(after.type,undefined);
  }
  const done=s.update([...events,{...end,at:29000}],29001);
  assert.equal(done.state,'done');assert.equal(done.ack,'已核对');assert.equal(done.rank,1);
  assert.equal(s.update([read()],31000),done);
  for(const changed of [null,{...end,winners:[1]},{kind:'sync',at:16000},{...read(),at:16000}]) {
    const separate=session();separate.update(events,9000);separate.submitted();
    assert.equal(separate.update(changed?[...events,changed]:events,changed?16100:43000).state,'stop');
  }
});
