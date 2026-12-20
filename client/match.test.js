'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {inspectTable}=require('../lib/input');
const {Session}=require('./feed');
const {boundary}=require('./match');
function room() {
  return {seat_list:[2,3,12345,9],players:[{account_id:12345}],is_game_start:false,
    robots:[{account_id:2},{account_id:3},{account_id:9}],game_config:{
      category:1,meta:{room_id:52413},mode:{mode:2,ai:true,detail_rule:{
        time_fixed:300,time_add:0,dora_count:3,shiduan:1,init_point:25000,fandian:30000,can_jifei:true
      }}
    }};
}
function read(t=room()){return {...inspectTable(t,new Set([12345])),at:1500};}
const start={kind:'start',wind:0,dealer:0,honba:0,at:9000,sticks:0,scores:[25000,25000,25000,25000]};
const win={kind:'end',result:'win',at:13000,scores:[18000,32000,25000,25000],winners:[1]};
const session=()=>new Session({since:1000});
test('只接友人场半庄，必须具备三份与座位一一匹配的电脑记录',()=>{
  assert.equal(read().practice,true);
  for (const mutate of [r=>r.game_config.mode.ai=false,r=>r.game_config.category=2,
    r=>r.players.push({account_id:2}),r=>r.robots.pop(),r=>r.robots[1].account_id=2,
    r=>r.robots[1].account_id=8,r=>r.robots[2].account_id=12345,r=>r.game_config.meta.room_id=0,
    r=>r.game_config.mode.mode=3,r=>r.game_config.mode.detail_rule.init_point=35000,
    r=>r.game_config.mode.detail_rule.fandian=35000,r=>r.game_config.mode.detail_rule.time_fixed=5,
    r=>r.game_config.mode.detail_rule.some_mode=true,r=>r.game_config.mode.detail_rule.can_jifei=false]) {
    const t=room();mutate(t);
    assert.equal(session().update([read(t)],2000).state,'stop');
  }
  for (const e of [{dealer:2},{wind:1},{honba:1},{sticks:1},{scores:[26000,24000,25000,25000]}]) {
    assert.equal(session().update([read(),{...start,...e}],9400).state,'stop');
  }
});
test('半庄普通和牌不停止，南四局庄家未居首连庄，结束后一场即锁定',()=>{
  const s=session(),t=read();
  const a=[t,start,win];
  assert.equal(s.update(a.slice(),14500).state,'settling');
  const south={...start,at:25000,wind:1,dealer:3,scores:win.scores};
  const dealer={...win,at:35000,winners:[3],scores:[18000,31000,24000,27000]};
  a.push(south,dealer);
  assert.equal(s.update(a.slice(),40500).state,'settling');
  const again={...south,at:52000,honba:1,scores:dealer.scores};
  a.push(again,{...win,at:80000});
  const result=s.update(a,81000);
  assert.equal(result.state,'done');assert.equal(result.rank,2);
  assert.equal(result.roundLabel,'南四局 1 本场');
  assert.deepEqual(s.update([...a,{...t,at:85000}],86000),result);
});
test('击飞、南四局未满三万及西入，模糊的终局必须留出下一局时间',()=>{
  const decide=(wind,dealer,end)=>boundary('hanchan',{wind,dealer},{...win,...end});
  assert.equal(decide(0,0,{scores:[-1000,33000,33000,35000]}),'final');
  assert.equal(decide(0,1,{scores:[0,35000,35000,30000]}),'open');
  assert.equal(decide(1,3,{scores:[21000,29000,25000,25000]}),'open');
  assert.equal(decide(1,3,{winners:[3],scores:[18000,25000,25000,32000]}),'possible');
  assert.equal(decide(1,3,{result:'draw',tenpai:[false,false,true,true]}),'open');
  assert.equal(decide(2,0,{scores:[21000,29000,25000,25000]}),'open');
  assert.equal(decide(2,1,{}),'possible');
  assert.equal(decide(2,1,{result:'abort'}),'open');
  const history=[read(),start,win,{...start,at:35000,wind:1,dealer:3,scores:win.scores},
    {...win,at:60000,winners:[3],scores:[16000,27000,23000,34000]}];
  const s=session();
  assert.equal(s.update(history,66000).state,'settling');
  assert.equal(s.update(history,99000).state,'done');
});
