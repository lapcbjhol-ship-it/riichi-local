'use strict';
// Offline only. No desktop code, client access, recording output or writes.
const assert=require('node:assert/strict');
const path=require('node:path');
const {source,records}=require('../../lib/input');
const {Session}=require('../feed');
const {load}=require('./runtime');
const {decision,next}=require('./actions');
const db=source(),games=[];
for(const file of db.files()) {
  let t;
  for(const e of records(file,db.ids,3)) {
    if(e.kind==='table') {
      t=null;
      if(e.count===3 && e.me>=0 && e.fresh && ['other','sanma','sanma-east'].includes(e.format)) {
        t=[e];games.push(t);
      }
    }else if(t)t.push(e);
  }
}
const model=load(path.resolve(__dirname,'../../artifacts/silver-sanma-check'));
const stats={tables:games.length,hands:0,complete:0,verifiedSouth:0,prompts:0,actions:{},receipts:0};
const elapsed=[];
try {
  for(const game of games) {
    const table=game[0],me=table.me;
    let start=-1;
    for(const [i,e] of game.entries()) {
      if(e.kind==='start'){start=i;stats.hands++;}
      if(e.kind==='end'){stats.complete++;start=-1;}
      if(start<0||!e.op?.list.length)continue;
      const hand={me,events:game.slice(start,i+1)};
      // The opponent's future move is not supplied to the model.
      const turn=decision(hand,model.infer);
      elapsed.push(turn.ms);
      stats.prompts++;
      stats.actions[turn.action]=(stats.actions[turn.action]||0)+1;
      assert.ok(turn.type===0||turn.legal.includes(turn.type));
      if(turn.position)assert.equal(turn.hand[turn.position-1],turn.tile);
      const after=game[i+1];
      if(!after)continue;
      // The historic player often chose a different action. Only test the
      // receipt on a matching action, never score agreement as strength.
      if((turn.type===11 && after.kind==='kita' && after.seat===me) ||
         ([1,7].includes(turn.type) && after.seat===me && after.kind==='discard' &&
          after.tile===turn.tile && after.riichi===(turn.type===7)) ||
         ([8,9].includes(turn.type) && after.kind==='end' && after.winners.includes(me))) {
        assert.equal(next(turn,after,me),'已核对');
        stats.receipts++;
      }
    }
    if(!table.silverSanma)continue;
    // Independent prefixes are needed because the later actual actions
    // need not match the policy. Use the production clock and room gates.
    for(const [i,e] of game.entries()) {
      if(e.kind!=='start' && e.kind!=='end' && !e.op)continue;
      const session=new Session({ranked:true,format:'sanma',since:table.at-1},
        {decision:hand=>decision(hand,model.infer),next});
      const prefix=game.slice(0,i+1);
      assert.equal(session.update(prefix.slice(0,1),table.at).state,'settling');
      const frame=session.update(prefix,e.at);
      assert.notEqual(frame.state,'stop',frame.reason);
      if(i===game.length-1 && e.kind==='end') {
        const final=session.update(prefix,e.at+39000);
        if(final.state==='done')stats.verifiedSouth++;
      }else assert.notEqual(frame.state,'done');
    }
  }
}finally{model.close();}
assert.ok(stats.prompts>0);
const [cold,...warm]=elapsed;
warm.sort((x,y)=>x-y);
console.log(JSON.stringify({...stats,coldMs:Math.round(cold),
  p99Ms:Math.ceil(warm[Math.floor(warm.length*.99)]),maxWarmMs:Math.ceil(warm.at(-1))}));
