'use strict';
const {Feed,Refusal,decision,rejoinTicket}=require('./feed');
const fs=require('node:fs');
const {scanTable}=require('../lib/practice');
const {audit}=require('../lib/practice-report');
const {save}=require('./report');
const path=require('node:path');
const rl=require('node:readline').createInterface({input:process.stdin,terminal:false});
// The build selects the table profile. Refuse a mismatched EXE/module pair.
const ranked=typeof RANKED_BUILD!=='undefined' && RANKED_BUILD===true;
const east=typeof SILVER_EAST_BUILD!=='undefined' && SILVER_EAST_BUILD===true;
const format=east?'east':'hanchan';
const rejoining=process.argv.includes('--silver-rejoin');
const profile=rejoining?'silver-rejoin':east?'silver-east':ranked?'ranked-south':'practice';
const ticketFile=path.join(__dirname,'运行记录','银之间续接.json');
let savedTicket=false,closedTicket=false;
const canRejoin=id=>id==='582500'||id==='mix50';
function readTicket() {
  if(fs.statSync(ticketFile).size>512)throw Error();
  const ticket=JSON.parse(fs.readFileSync(ticketFile,'utf8'));
  if(!Number.isSafeInteger(ticket?.at) || typeof ticket.opening!=='string' || !/^[0-9a-f]{64}$/.test(ticket.opening))throw Error();
  const fields=Object.keys(ticket).sort().join(',');
  if(fields==='at,opening')return ticket; // Existing pure 582500 records.
  if(fields==='at,opening,seed,strategyId' && ticket.strategyId==='mix50' &&
      typeof ticket.seed==='string' && /^[0-9a-f]{32}$/.test(ticket.seed))return ticket;
  throw Error();
}
function remember(frame) {
  if(!ranked || east || !canRejoin(strategy?.id) || !feed.session.prior?.[0]?.silverSouth ||
      frame.state==='stop' || frame.state==='busy')return;
  const done=frame.state==='done';
  if(done?closedTicket:(savedTicket || rejoining || feed.session.prior.length<2))return;
  try {
    const ticket=done?{closed:true}:rejoinTicket(feed.session.prior,strategy.key);
    fs.mkdirSync(path.dirname(ticketFile),{recursive:true});
    fs.writeFileSync(ticketFile,JSON.stringify(ticket));
    if(done)closedTicket=true;else savedTicket=true;
  } catch {
    // The optional recovery record must not interrupt normal play.
  }
}
const respond=obj=>process.stdout.write(JSON.stringify({...obj,profile,
  strategy:strategy?.label,strategyId:strategy?.id})+'\n');
let feed,stopped,strategy,reported=false;
function verifyStrategy(key) {
  if(key?.id==='mix50') {
    verifyStrategy('ranked');
    verifyStrategy(key.model);
  }
  const start={kind:'start',wind:0,dealer:0,honba:0,sticks:0,left:69,doras:['1p'],
    scores:[25000,25000,25000,25000],tiles:'1m 2m 3m 4m 5m 6m 1s 2s 3s 6p 7p 8p 4z 4z'.split(' '),
    op:{seat:0,list:[{type:1,combos:[]},{type:8,combos:[]}]}};
  const d=decision({me:0,format,events:[start]},true,key);
  if(d.type!==8)throw Error('策略自检未识别合法自摸');
}
try {
  const resume=process.argv.includes('--resume');
  if(ranked!==process.argv.includes('--ranked') || east!==process.argv.includes('--silver-east') ||
      (rejoining && (!ranked||east)) || (ranked && resume))
    stopped={state:'stop',reason:'程序与决策模块的牌桌类型不符，或尝试恢复段位桌'};
  else {
    let rejoin=null;
    if(rejoining && !process.argv.includes('--check-model')) {
      try {rejoin=readTicket();}
      catch {stopped={state:'stop',reason:'没有可核对的银之间四人南续接记录，或该桌已结束'};}
    }
    if(!stopped && typeof RANKED_BUILD!=='undefined' && RANKED_BUILD) {
      try {
        strategy=require('./mortal/runtime').loadStrategy(__dirname,rejoin?.seed);
        if(rejoining && (!canRejoin(strategy.id) || (rejoin && strategy.id!==(rejoin.strategyId??'582500'))))
          stopped={state:'stop',reason:'续接需要与开桌时相同的 582500 或五五混合策略'};
        else if(east && strategy.id!=='582500')throw Error('东风战策略不符');
        else verifyStrategy(strategy.key);
      } catch(err) {
        const safe=/^(缺少 [\w.]+，请完整解压或切换策略|[\w.]+ 校验失败，请重新解压|策略名称无效，请用切换策略重新设置|策略自检未识别合法自摸)$/;
        stopped={state:'stop',reason:east?'银之间四人东要求 Mortal 582500，模型或配置检查未通过':safe.test(err.message)?err.message:'策略加载或推理自检失败，请完整解压或用切换策略选择原版'};
      }
    }
    if(!stopped && process.argv.includes('--check-model'))stopped={state:'ready'};
    if(!stopped)feed=new Feed({resume,ranked,format,rejoin,strategy:strategy?.key});
  }
}
catch {stopped={state:'stop',reason:'未找到本机 mahjong-helper 配置或座位信息，请检查 MAHJONG_HELPER_HOME'};}
rl.once('close',()=>strategy?.close());
rl.on('line',s=>{
  if(s==='review' && !reported && feed?.session?.finished?.state==='done') {
    reported=true;
    try {
      const {completed}=scanTable(feed.events.slice(feed.session.bound.offset),ranked,format);
      if(completed.length!==feed.session.finished.round)throw Error('incomplete history');
      const rows=audit(completed,feed.session.strategy), moves=rows.flatMap(r=>r.moves);
      const dir=path.join(__dirname,'运行记录');
      const files=save(rows,dir,(east?'银之间四人东复盘-':ranked?'段位四人南复盘-':'半庄复盘-')+Date.now(),ranked,east);
      respond({state:'review',...files,total:moves.length,matched:moves.filter(m=>m.match===true).length,
        unclear:moves.filter(m=>m.match==null).length});
    } catch {respond({state:'unavailable'});}
    return;
  }
  if (s!=='poll' && !(ranked && (s==='sent'||s==='wait-chi'))) return rl.close();
  try {
    if (!stopped && s==='sent') feed.session.submitted();
    if (!stopped && s==='wait-chi') feed.session.waitForChi();
    const frame=stopped||feed.poll();
    if(!stopped)remember(frame);
    respond(frame);
  }
  catch(err) {
    stopped={state:'stop',reason:err instanceof Refusal?err.message:'本机牌局日志读取失败'};
    respond(stopped);
  }
});
