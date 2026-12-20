'use strict';
// Offline input validation. These are historical decisions by a person.
// Never use a person's following move as the acknowledgement of an AI click.
const {source,records}=require('../lib/input');
const {Session}=require('./feed');
const {scanTable}=require('../lib/practice');
const assert=require('node:assert/strict');

function* histories(data){
  for(const file of data.files()){
    let table=null;
    for(const e of records(file,data.ids)){
      if(e.kind==='table'){
        if(table)yield table;
        table=e.rankedSouth?[e]:null;
      } else if(table)table.push(e);
    }
    if(table)yield table;
  }
}
function validate(stream){
  const table=stream[0],last=stream.at(-1);
  function before() {
    const s=new Session({ranked:true,since:table.at-1});
    const initial=s.update([table],table.at);
    assert.equal(initial.state,table.fresh?'settling':'stop');
    return s;
  }
  if(!table.fresh){before();return {state:'reconnect'};}
  const times=[],actions={};
  let forced=0,submitted=0,zeroBank=0;
  for(const [i,e] of stream.entries()) {
    if(!e.op || e.kind==='end')continue;
    const prefix=stream.slice(0,i+1);
    const s=before(),start=performance.now();
    const f=s.update(prefix,e.at);
    if(f.state==='idle'){forced++;continue;}
    assert.equal(f.state,'turn','事件 '+i+' · '+f.reason);
    assert.equal(f.index,i);assert.equal(f.remaining,e.op.extra+e.op.fixed);
    if(!e.op.extra)zeroBank++;
    if(f.position)assert.equal(f.hand[f.position-1],f.tile);
    times.push(performance.now()-start);
    actions[f.action]=(actions[f.action]||0)+1;
    s.submitted();
    const waiting=s.update(prefix,e.at+120);
    assert.equal(waiting.state,'pending');
    assert.equal(waiting.type,undefined);
    submitted++;
  }
  const s=before(),at=last.at;
  let final=s.update(stream,at);
  if(final.state==='settling')final=s.update(stream,at+38000);
  assert.notEqual(final.state,'stop',final.reason);
  const {completed}=scanTable(stream,true);
  assert.equal(submitted,times.length);
  if(final.state==='done'){
    assert.equal(final.round,completed.length);
    assert.equal(last.kind,'end');
    assert.equal(s.update([table],at+60000),final);
  }else{
    // Incomplete samples must fail closed when their input stops.
    assert.equal(s.update(stream,at+60000).state,'stop');
  }
  return {state:final.state==='done'?'complete':'incomplete',hands:completed.length,
    events:stream.length,forced,zeroBank,actions,times};
}
function main() {
  const samples={complete:0,incomplete:0,reconnect:0,skippedRecent:0};
  const result={samples,hands:0,events:0,decisions:0,forced:0,zeroBank:0,actions:{}},times=[];
  for(const stream of histories(source())){
    if(!(Date.now()-stream.at(-1).at>60000)){samples.skippedRecent++;continue;}
    const row=validate(stream);
    samples[row.state]++;
    if(row.state==='reconnect')continue;
    for(const key of ['hands','events','forced','zeroBank'])result[key]+=row[key];
    for(const [k,v] of Object.entries(row.actions))result.actions[k]=(result.actions[k]||0)+v;
    times.push(...row.times);
  }
  assert.ok(times.length,'缺少可复算的历史段位四人南记录');
  times.sort((a,b)=>a-b);
  result.decisions=times.length;
  result.ms={p95:Math.ceil(times[Math.ceil(.95*times.length)-1]),max:Math.ceil(times.at(-1))};
  console.log(JSON.stringify(result));
}
if(require.main===module)main();
module.exports={validate};
