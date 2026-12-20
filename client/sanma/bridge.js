'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createInterface}=require('node:readline');
const {Feed,Refusal,sanmaTicket}=require('../feed');
const {requireThat:check}=require('../../lib/input');
const {load}=require('./runtime');
const {decision,next}=require('./actions');

const rejoining=process.argv.includes('--silver-rejoin');
const strategy='Mortal 3p V4',strategyId='mortal3p',profile=rejoining?'silver-sanma-rejoin':'silver-sanma';
const reply=obj=>process.stdout.write(JSON.stringify({...obj,profile,strategy,strategyId})+'\n');
const rl=createInterface({input:process.stdin,terminal:false});
const history=new Map();
let stopped,feed,runtime,reported=false;
const ticket=path.join(__dirname,'运行记录','银之间三人南续接.json');
let saved=false,closed=false;
function readTicket() {
  try {
    if(fs.statSync(ticket).size>512)throw Error();
    const r=JSON.parse(fs.readFileSync(ticket,'utf8'));
    if(Object.keys(r).sort().join(',')!=='at,opening,profile' || !Number.isSafeInteger(r.at) ||
        r.profile!=='silver-sanma-mortal3p-v4' || typeof r.opening!=='string' ||
        !/^[0-9a-f]{64}$/.test(r.opening))throw Error();
    return r;
  } catch {throw new Refusal('没有可核对的三人南续接记录，或该桌已结束');}
}
function remember(frame) {
  const rows=feed?.session?.prior,done=frame.state==='done';
  if(!rows || rows.length<2 || ['busy','stop'].includes(frame.state) ||
      (done?closed:(rejoining||saved)))return;
  try {
    fs.mkdirSync(path.dirname(ticket),{recursive:true});
    fs.writeFileSync(ticket,JSON.stringify(done?{closed:true}:sanmaTicket(rows)));
    if(done)closed=true;else saved=true;
  }catch{/* Recovery metadata is optional for a new table. */}
}
function verify(infer) {
  const opening={kind:'start',dealer:0,wind:0,honba:0,sticks:0,left:54,doras:['4p'],
    scores:[35000,35000,35000]};
  for(const [t,legal,want] of [['9m',[1,8],8],['4z',[1,11],11],['3p',[1,7],7]]) {
    const tiles='1m 1m 2p 3p 4p 7s 8s 9s 1z 1z 1z 9m 9m'.split(' ').concat(t);
    const op={seat:0,fixed:8000,extra:20000,
      list:legal.map(type=>({type,combos:type===7?[[t]]:[]}))};
    const result=decision({me:0,events:[{...opening,tiles,op}]},infer);
    check(result.type===want && (want!==7 || result.tile===t),'三麻策略自检失败');
  }
}
function review() {
  const session=feed.session,rows=session.prior,me=rows[0].me;
  const data=[['局次','事件','策略','动作','牌张','回执']];
  let matched=0,unclear=0;
  for(const [index,t] of history) {
    const start=rows.findLastIndex((v,k)=>v.kind==='start'&&k<=index);
    const again=decision({me,events:rows.slice(start,index+1)},runtime.infer);
    check(again.type===t.type&&again.tile===t.tile&&again.position===t.position&&
      again.own.join()===t.own.join(),'三麻复算不符');
    let ack='未能确认';
    try {ack=next(again,rows[index+1],me);}catch{}
    if(ack==='未能确认'||ack==='局面已推进')unclear++;else matched++;
    data.push([t.roundLabel,index,strategy,t.action,t.name||t.own.join(' '),ack]);
  }
  const dir=path.join(__dirname,'运行记录'),base='银之间三人南复盘-'+Date.now();
  const file=base+'.csv',html=base+'.html';
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,file),'\uFEFF'+data.map(row=>row.join(',')).join('\r\n'));
  const escaped=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const table=data.map((r,i)=>'<tr>'+r.map(x=>i?'<td>'+escaped(x)+'</td>':'<th>'+escaped(x)+'</th>').join('')+'</tr>').join('');
  fs.writeFileSync(path.join(dir,html),'<!doctype html><html lang="zh-CN"><meta charset="utf-8">'+
    '<title>银之间三人南复盘</title><style>body{max-width:900px;margin:40px auto;font:16px/1.6 system-ui;color:#1b333d}'+
    'table{border-collapse:collapse;width:100%;text-align:left}td,th{padding:8px 14px}th{background:#125851;color:white}'+
    'tr:nth-child(odd){background:#eef6f5}</style><h1>银之间三人南复盘</h1>'+
    (rejoining?'<p>本表只包含续接后的操作。局数和点数来自整桌。</p>':'')+'<p>'+session.finished.round+
    ' 局 · '+session.finished.score+' 点 · 核对一致 '+matched+' 次 · 无法确认 '+unclear+' 次</p><table>'+table+'</table></html>');
  return {state:'review',matched,unclear,total:history.size,file,html};
}

try {
  const checkOnly=process.argv.includes('--check-model');
  const expected=(checkOnly?'--check-model ':'')+'--ranked '+(rejoining?'--silver-rejoin ':'')+'--silver-sanma';
  if(process.argv.slice(2).sort().join(' ')!==expected)
    throw new Refusal('三麻助手与决策程序不匹配');
  const rejoin=rejoining&&!checkOnly?readTicket():null;
  runtime=load(__dirname);
  verify(runtime.infer);
  if(checkOnly)stopped={state:'ready'};
  else feed=new Feed({ranked:true,format:'sanma',strategy:{label:strategy},rejoin},{
    decision:hand=>decision(hand,runtime.infer),next
  });
}catch(e){
  stopped={state:'stop',reason:e instanceof Refusal?e.message:'三麻模型或本机牌谱自检失败'};
}
rl.once('close',()=>runtime?.close());
rl.on('line',s=>{
  if(s==='review' && !reported && feed?.session?.finished?.state==='done') {
    reported=true;
    try {reply(review());}catch{reply({state:'unavailable'});}
    return;
  }
  if(s!=='poll' && s!=='sent')return rl.close();
  try {
    if(!stopped && s==='sent')feed.session.submitted();
    const frame=stopped||feed.poll();
    remember(frame);
    if(frame.state==='turn')history.set(frame.index,frame);
    reply(frame);
  }catch(e){
    stopped={state:'stop',reason:e instanceof Refusal?e.message:'三麻牌谱读取失败'};
    reply(stopped);
  }
});
