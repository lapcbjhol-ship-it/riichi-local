'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {Session,checkNext,readSnapshot}=require('./feed');
const {inspectTable}=require('../lib/input');
const {evaluate}=require('../lib/practice');
function fixture() {
  const t={seat_list:[1024,31,32,33],players:[{account_id:1024}],is_game_start:false,
    game_config:{category:1,mode:{mode:3,ai:true,detail_rule:{dora_count:3,time_fixed:300,time_add:0}}}};
  const table={...inspectTable(t,new Set([1024])),at:1000};
  const start={kind:'start',wind:0,dealer:0,honba:0,sticks:0,left:69,at:8000,
    scores:[25000,25000,25000,25000],doras:['1m'],
    tiles:'1m 2m 3m 4m 5m 6m 1s 2s 3s 6p 7p 8p 4z 4z'.split(' '),
    op:{seat:0,fixed:303000,extra:0,list:[{type:1,combos:[]},{type:8,combos:[]}]}};
  const end={kind:'end',at:10400,result:'win',winners:[0],scores:[73000,9000,9000,9000]};
  return {table,start,end};
}
const session=()=>new Session({since:950,format:'hand'});
test('增量读取只复用完整且未改动的行，支持多字节内容和空尾行',()=>{
  const row=t=>JSON.stringify({time:'2026-12-19T04:00:00Z',level:'INFO',
    message:JSON.stringify({seat:1,is_liqi:false,tile:t,label:'中文记录'})})+'\r\n';
  const ids=new Set([1]),a='\ufeff'+row('1m')+'\n',b=row('2p');
  const snapshot=(raw,prev,file='x')=>readSnapshot(file,Buffer.from(raw),ids,prev);
  const first=snapshot(a),second=snapshot(a+b,first);
  assert.equal(second.events.length,2);
  assert.equal(second.events[0],first.events[0]);
  assert.notEqual(second.events,first.events);
  assert.deepEqual(second,snapshot(a+b));
  assert.deepEqual(snapshot(a+b,second),second);
  assert.deepEqual(snapshot(a,second),first);
  assert.deepEqual(snapshot('',second),snapshot(''));
  assert.notEqual(snapshot(a,first,'y').events[0],first.events[0]);
  const changed=snapshot(a.replace('1m','2m')+b,first);
  assert.equal(changed.events[0].tile,'2m');
  assert.deepEqual(snapshot(a+b,changed),second);
  assert.throws(()=>snapshot(a+b.trimEnd(),first),/末行/);
  assert.equal(snapshot(a+'bad\n',first).events[1].kind,'broken');
  assert.equal(snapshot(a+'access_token=redacted\n',first).events.length,1);
  assert.doesNotMatch(JSON.stringify(second),/中文记录|label|message|access_token/);
});
test('增量读取后发现旧行变化仍由同一牌桌拒绝',()=>{
  const {table,start}=fixture(),ids=new Set([1024]);
  const row=JSON.stringify({time:'1970-01-01T00:00:08.500Z',level:'INFO',
    message:JSON.stringify({seat:0,is_liqi:false,tile:'4z'})})+'\n';
  const x=readSnapshot('x',Buffer.from(row),ids);
  const s=session();
  assert.equal(s.update([table,start,...x.events],8900,'x').state,'idle');
  const y=readSnapshot('x',Buffer.from(row.replace('4z','1p')+'\n'),ids,x);
  assert.match(s.update([table,start,...y.events],9100,'x').reason,/改写/);
});
test('本家立直后空选项摸牌为客户端强制摸切，不能额外点击或记为决策',()=>{
  const {table,start}=fixture();
  const deal={...start,op:null,tiles:'1m 2m 3m 4m 5m 6m 1p 2p 3p 1s 2s 5z 5z 7z'.split(' ')};
  const discard={kind:'discard',seat:0,at:9000,tile:'7z',tsumogiri:true,riichi:true};
  const forced={kind:'draw',seat:0,at:13000,tile:'1m',left:68,op:{seat:0,fixed:300000,extra:0,list:[]}};
  const stream=[deal,discard,forced];
  assert.equal(session().update([table,...stream],13200).state,'idle');
  assert.equal(evaluate({me:0,events:stream}).decisions.length,0);
  assert.equal(session().update([table,deal,{...discard,riichi:false},forced],13200).state,'stop');
  assert.equal(session().update([table,...stream],23500).state,'stop');
  assert.equal(session().update([table,deal,discard,{...forced,seat:1}],13200).state,'stop');
});
test('吃牌被同一张牌的碰杠或和牌截断，不会错误确认成已吃',()=>{
  const call={type:2,meld:'p34-5',source:{seat:3,tile:'4p'}};
  const pon={kind:'meld',seat:1,tiles:['4p','4p','4p'],froms:[1,1,3]};
  assert.equal(checkNext(call,pon,0),'他家优先碰杠');
  assert.equal(checkNext(call,{kind:'end',result:'win',winners:[1]},0),'他家优先和牌');
  assert.throws(()=>checkNext(call,{...pon,tiles:['5p','5p','5p']},0));
  assert.throws(()=>checkNext(call,{...pon,froms:[1,1,2]},0));
  assert.throws(()=>checkNext(call,{...pon,seat:0,froms:[0,0,3]},0));
});
test('首次轮询等待新桌，恢复模式只接未结束的有效练习桌',()=>{
  const {table,start,end}=fixture();
  assert.equal(new Session({since:9000}).update([table,start],9500).state,'wait');
  assert.equal(new Session({since:9000,resume:true,format:'hand'}).update([table,start],9500).state,'turn');
  assert.equal(new Session({since:12000,resume:true}).update([table,start,end],12000).state,'stop');
  assert.equal(session().update([],700000).state,'stop');
});
test('自动和牌只触发同一个决策，结算后不会自动接下一桌',()=>{
  const {table,start,end}=fixture(),s=session();
  assert.equal(s.update([table],1300).state,'settling');
  const f=s.update([table,start],9000);
  assert.equal(f.action,'自摸');assert.equal(f.type,8);assert.equal(f.hand.length,14);
  assert.equal(s.update([table,start],9300).index,f.index);
  const closed=s.update([table,start,end],11000);
  assert.equal(closed.state,'done');assert.equal(closed.won,true);
  assert.equal(closed.score,73000);assert.equal(closed.ack,'已核对');
  assert.deepEqual(s.update([table,start,end,{...table,at:12000}],12000),closed);
  assert.doesNotMatch(JSON.stringify(f),/1024|account|_id|token|password/);
});
test('未知房间、真人、非四麻、普通时限、重连、未来时间均拒绝并锁存',()=>{
  const {table,start}=fixture();
  for(const patch of [{practice:false},{count:3},{me:-1},{fresh:false},{trainingClock:false},{at:50000}]) {
    const s=session();
    assert.equal(s.update([{...table,...patch},start],9000).state,'stop');
    assert.equal(s.update([table,start],9500).state,'stop');
  }
});
test('未结束时断档、乱序、日志改写、换文件、换桌均停机',()=>{
  const {table,start,end}=fixture();
  for(const history of [[table],[],[table,{...start,sticks:1}],[table,start,{...table,at:9000}],
    [table,start,{...end,at:4000}],[table,start,{...start,at:9000}],
    ...['sync','broken','unknown'].map(kind=>[table,start,{kind,at:9000}])]) {
    const s=session();
    assert.equal(s.update([table,start],8000).state,'turn');
    assert.equal(s.update(history,11000).state,'stop');
  }
  const s=session();s.update([table,start],8500,'one');
  assert.equal(s.update([table,start],9500,'other').state,'stop');
});
test('超时、非法操作、错误座位及实际出牌不一致均拒绝',()=>{
  const {table,start}=fixture();
  for(const op of [{seat:1},{extra:1},{fixed:5000},{list:[{type:11}]},{list:[]},{list:[{type:1}]},
    {list:[{type:8},{type:8}]}]) {
    assert.equal(session().update([table,{...start,op:{...start.op,...op}}],9050).state,'stop');
  }
  assert.equal(session().update([table,start],307000).state,'stop');
  assert.throws(()=>checkNext({type:1,tile:'0p'},{kind:'discard',seat:0,tile:'5p'},0));
  assert.throws(()=>checkNext({type:7,tile:'6s'},{kind:'discard',seat:0,tile:'6s'},0));
  assert.throws(()=>checkNext({type:0},{kind:'meld',seat:0},0));
  assert.throws(()=>checkNext({type:8},{kind:'end',winners:[2]},0));
  assert.equal(checkNext({type:0},{kind:'meld',seat:1},0),'局面已推进');
});
test('流局只等待本桌，上一局与下一局的点数必须相同',()=>{
  const {table,start}=fixture();
  start.dealer=1;start.tiles.pop();start.op=null;
  const end={kind:'end',at:12000,result:'draw',scores:start.scores,winners:[]};
  const s=session();
  assert.equal(s.update([table,start],8500).state,'idle');
  assert.equal(s.update([table,start,end],13000).state,'settling');
  const again={...start,at:25000,honba:1};
  assert.equal(s.update([table,start,end,again],26000).round,2);
  assert.equal(session().update([table,start,end,{...again,scores:[24000,25000,25000,26000]}],26000).state,'stop');
  assert.equal(session().update([table,start,end],70000).state,'stop');
  assert.equal(session().update([table,start,{...end,final:true}],13000).state,'done');
});
