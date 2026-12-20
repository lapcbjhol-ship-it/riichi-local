'use strict';
// End-to-end local dry run. No local account or practice log is needed.
// Replay the same decisions as the simulator, one event at a time through
// the guard, checking acknowledgements before revealing the next choice.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {Session}=require('./feed');
const {runHand}=require('../test/practice-replay.cjs');
const tally={hands:0,events:0,turns:0,auto:0,callsWithChoices:0,actions:{}};
const ranked=process.argv.includes('--ranked');
const table={kind:'table',me:0,at:2000,practice:!ranked,rankedSouth:ranked,fresh:true,format:'hanchan',count:4,trainingClock:!ranked};
const session=new Session({since:1000,ranked}),prefix=[table];
function verify({me,events,decisions},last) {
  const oracle=new Map(decisions.map(d=>[d.event,d]));
  let locked=false,frame;
  for (const [i,event] of events.entries()) {
    const now=8000+prefix.length*450;
    const op=ranked && event.op ? {...event.op,fixed:event.kind==='start'?8000:5000,extra:(i%21)*1000}:event.op;
    prefix.push({...event,op,at:now});
    frame=session.update(prefix.slice(),now);
    assert.notEqual(frame.state,'stop',i+' '+frame.reason+' '+JSON.stringify(events.slice(Math.max(i-1,0),i+1)));
    const d=oracle.get(i);
    if (d && locked && d.legal.length===1 && d.legal[0]===1) {
      assert.equal(frame.state,'idle');tally.auto++;
    } else if (d) {
      assert.equal(frame.state,'turn');
      assert.equal(frame.action,d.action);
      assert.equal(frame.tile,d.tile||'');
      assert.equal(frame.meld,d.meld||'');
      if(frame.position) assert.equal(frame.hand[frame.position-1],d.tile);
      if(frame.combo) {
        assert.deepEqual(frame.choices[frame.combo-1].slice().sort(),frame.own.slice().sort());
        if(frame.choices.length>1)tally.callsWithChoices++;
      }
      const again=session.update(prefix.slice(),now+20);
      assert.equal(again.index,frame.index);
      assert.equal(again.ms,frame.ms);
      if(ranked) {
        session.submitted();
        assert.equal(session.update(prefix.slice(),now+120).state,'pending');
      }
      tally.turns++;tally.actions[d.action]=(tally.actions[d.action]||0)+1;
    } else assert.notEqual(frame.state,'turn');
    if(event.kind==='discard'&&event.seat===me&&event.riichi)locked=true;
    tally.events++;
  }
  if(last && frame.state==='settling')frame=session.update(prefix,prefix.at(-1).at+39000);
  assert.equal(frame.state,last?'done':'settling');
  if (last)assert.equal(frame.score,paipu.defen[0]);
  tally.hands++;
}
const file=process.argv.slice(2).find(v=>v!=='--ranked')||path.resolve(__dirname,'../测试结果/第一场完整牌谱.json');
const {options,paipu}=JSON.parse(fs.readFileSync(file,'utf8'));
assert.equal(options.players[0],'full');
assert.equal(options.mode,'hanchan');
assert.equal(paipu.qijia,0);
for (let i=0;i<paipu.log.length;i++) {
  try {runHand(paipu,i,0,'full',data=>{
    const next=paipu.log[i+1]?.[0]?.qipai;
    data.events.at(-1).scores=next?[0,1,2,3].map(s=>next.defen[(s+4-next.jushu)%4]):paipu.defen;
    verify(data,!next);
  });}
  catch(err) {console.error('复现',path.basename(file),i+1);throw err;}
}
console.log(JSON.stringify(tally));
