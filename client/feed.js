'use strict';

// The native host can only ask for the next local decision. It can't supply
// events, player IDs, coordinates, files, or an instruction to ignore a guard.
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const {source, decodeRecords} = require('../lib/input');
const {evaluate, practiceDisplay, meld} = require('../lib/practice');
const {boundary,roundLabel}=require('./match');

const TYPES={'打':1,'吃':2,'碰':3,'暗杠':4,'明杠':5,'加杠':6,'立直':7,'自摸':8,'荣和':9,'九种九牌':10,'过':0};
function guard(ok, reason) { if (!ok) throw new Refusal(reason); }
class Refusal extends Error {}
function sameTile(a,b) { return a && b && a.replace('0','5')===b.replace('0','5'); }

function decision(hand,ranked=false,strategy=ranked?'ranked':'full') {
  const {me,events}=hand, e=events.at(-1), op=e.op;
  guard(op?.seat===me && op.list.length, '操作座位不符');
  const legal=op.list.map(o=>o.type);
  guard(legal.every(n=>n>0&&n<=10)&&new Set(legal).size===legal.length,'未知或重复的选项');
  const {wind,decisions}=evaluate(hand,strategy,true);
  const d=practiceDisplay(decisions.at(-1),e.kind==='start'&&wind==='东');
  guard(d && d.event===events.length-1 && d.hand.length>=1 && d.hand.length<=14,'手牌还原失败');
  const type=TYPES[d.action], choices=op.list.find(o=>o.type===type)?.combos||[];
  guard(type===0 ? !legal.includes(1) : legal.includes(type),'动作不在本巡选项内');
  if (type===1 || type===7) {
    guard(d.position>0 && d.hand[d.position-1]===d.tile && (d.hand.length%3===2),'无法定位舍牌');
    const forbidden=op.list.find(o=>o.type===1)?.combos?.flat()||[];
    guard(!forbidden.some(t=>sameTile(t,d.tile)),'禁止食替');
    if (type===7) guard(choices.flat().some(t=>sameTile(t,d.tile)),'该牌无法立直');
  }
  if ([2,3,5].includes(type)) guard(d.combo>=1 && d.combo<=choices.length,'鸣牌候选不符');
  const {action,hand:tiles,position=0,tile='',name='',own=[],combo=0,ms}=d;
  const forcedAfterPass=type===0&&e.kind==='draw'&&e.seat===me&&
    events.some(v=>v.kind==='discard'&&v.seat===me&&v.riichi)?e.tile:null;
  return {action,type,hand:tiles,wind,position,tile,name,own,combo,choices,legal,ms,forcedAfterPass,
    ...(d.branch?{branch:d.branch}:{}),
    meld:d.meld||'',eventKind:e.kind,separate:e.kind==='draw'||e.kind==='start',
    source:e.kind==='discard'?{seat:e.seat,tile:e.tile}:null};
}

// Verify the actual visible result of the previous choice. A pass cannot
// always be established: an opponent may also have claimed that discard.
function checkNext(turn,next,me) {
  if(!next) return '';
  if(turn.type===0) {
    if(turn.forcedAfterPass) {
      guard(next.kind==='discard' && next.seat===me && next.tsumogiri && !next.riichi &&
        next.tile===turn.forcedAfterPass,'立直后的自动摸切不一致');
      return '已跳过并自动摸切';
    }
    guard(!['meld','kan','discard'].includes(next.kind)||next.seat!==me,'跳过后出现意外动作');
    guard(!next.winners?.includes(me),'跳过后出现意外和牌');
    return next.kind==='draw'?'已跳过':'局面已推进';
  }
  if (turn.type===1 || turn.type===7) {
    guard(next.kind==='discard'&&next.seat===me&&next.tile===turn.tile&&
      !!next.riichi===(turn.type===7),'实际舍牌或立直与决策不一致');
  }
  else if ([2,3,5].includes(turn.type)) {
    if (next.kind==='end' && next.result==='win' && next.winners.length && !next.winners.includes(me))
      return '他家优先和牌';
    if (turn.type===2 && turn.source && next.kind==='meld' && next.seat!==me &&
        [3,4].includes(next.tiles.length) && next.tiles.every(t=>sameTile(t,turn.source.tile)) &&
        next.froms.filter(s=>s===turn.source.seat).length===1 &&
        next.froms.every(s=>s===next.seat||s===turn.source.seat)) {
      meld(next);
      return '他家优先碰杠';
    }
    guard(next.kind==='meld'&&next.seat===me&&meld(next)===turn.meld,'实际鸣牌与决策不一致');
  }
  else if ([4,6].includes(turn.type))
    guard(next.kind==='kan'&&next.seat===me&&sameTile(next.tile,turn.own[0]),'实际杠牌与决策不一致');
  else if ([8,9].includes(turn.type))
    guard(next.kind==='end'&&next.winners.includes(me),'未能核对和牌');
  else guard(next.kind==='end'&&next.result==='abort','未能核对流局');
  return '已核对';
}

// Clocks in the table description are seconds. Per-turn budgets are ms.
// Only the current turn tells us how much of the time bank is left.
function timeLeft(e,me,age,ranked) {
  const {seat,fixed,extra}=e.op;
  guard(seat===me,'操作席位不符');
  if (ranked) {
    guard(fixed===(e.kind==='start'?8000:5000) && Number.isSafeInteger(extra) &&
      extra>=0 && extra<=20000,'段位场操作时限异常');
    const remaining=fixed+extra-Math.max(age,0);
    guard(remaining>850,'本巡剩余时间不足，请立即手动接管');
    return remaining;
  }
  guard(fixed>=300000 && fixed<=303000 && extra===0,'操作时限异常');
  guard(age<300000-3500,'本巡已过期或即将超时');
  return 300000-age;
}

// Only an already verified opening can be used for an explicit handoff.
// Never persist the initial tiles, account IDs or a raw log path.
function rejoinTicket(a,strategy) {
  const t=a[0],s=a[1];
  guard(t?.kind==='table' && t.silverSouth===true && t.fresh && s?.kind==='start' &&
    s.wind===0 && s.dealer===0 && s.honba===0 && s.sticks===0 && s.scores?.length===4 &&
    s.scores.every(n=>n===25000) && Number.isSafeInteger(t.at),'没有通过核对的银之间四人南起手');
  const mixed=strategy?.id==='mix50';
  const extra=mixed?{strategyId:strategy.id,seed:strategy.seed}:{};
  const binding=mixed?[t,s,extra]:[t,s];
  return {at:t.at,opening:createHash('sha256').update(JSON.stringify(binding)).digest('hex'),...extra};
}

// Separate binding for the three-seat launcher. A four-seat recovery
// record must never be usable by this profile, or vice versa.
function sanmaTicket([t,s]) {
  guard(t?.kind==='table' && t.silverSanma===true && t.format==='sanma' && t.fresh && t.count===3 &&
    [0,1,2].includes(t.me) && Number.isSafeInteger(t.at) && s?.kind==='start' &&
    s.wind===0 && s.dealer===0 && s.honba===0 && s.sticks===0 && s.left===54 &&
    s.scores?.length===3 && s.scores.every(n=>n===35000) && s.tiles?.length===(t.me===0?14:13),
    '没有通过核对的银之间三人南起手');
  const profile='silver-sanma-mortal3p-v4';
  return {profile,at:t.at,opening:createHash('sha256').update(JSON.stringify([profile,t,s])).digest('hex')};
}

// Bind to one file and one table of the selected kind. A rejected table
// cannot re-arm the process, even if a valid one subsequently appears.
class Session {
  constructor({since=Date.now(),resume=false,format='hanchan',ranked=false,strategy,rejoin=null}={},sanma=null) {
    this.sanma=sanma;
    this.rejoin=rejoin;
    this.since=since;this.resume=resume;this.bound=null;this.prior=null;
    this.saved=null;this.format=format;this.ranked=ranked===true;
    this.strategy=strategy??(this.ranked?'ranked':'full');
  }
  // Once a final click is sent, the client's own clock no longer says
  // how long the other seats can take to respond. Never re-offer this turn.
  submitted() {
    guard(this.ranked && this.pending && !this.pending.sent && !this.finished,'回执等待状态异常');
    this.pending.sent=true;
  }
  // The chi button has opened a picker, but no combination was submitted.
  // While observing it, never return the stale turn to the input host.
  waitForChi() {
    const t=this.pending?.turn;
    guard(this.ranked && !this.finished && t?.type===2 && !this.pending.sent &&
      t.eventKind==='discard' && t.choices.length>=2 && t.legal.includes(2) &&
      !t.legal.includes(9) && t.source?.seat===(this.prior[0].me+3)%4,
      '无法核对待选吃牌组合');
    this.pending.waitingChi=true;
    this.pending.sent=true;
  }
  update(events,now=Date.now(),file='local') {
    if (this.finished) return this.finished;
    try {
      const frame=this.read(events,now,file);
      if (frame.state==='done') this.finished=frame;
      return frame;
    } catch(err) {
      return this.finished={state:'stop',reason:err instanceof Refusal?err.message:'记录异常或策略未能给出合法操作'};
    }
  }
  read(events,now,file) {
    let offset=events.findLastIndex(e=>e.kind==='table'),table=events[offset];
    if (!this.bound) {
      if(this.sanma)guard(this.format==='sanma' && this.ranked && !this.resume,
        '三麻仅支持银之间三人南');
      else guard(!this.ranked || (!this.resume && ['hanchan','east'].includes(this.format)),'段位仅支持从新桌开始');
      guard(now-this.since<=600000 && now-this.since>=-1000,'等待新桌超时或系统时钟变化');
      if (this.rejoin!==null) {
        guard(this.ranked && !this.resume && Number.isSafeInteger(this.rejoin.at) &&
          table?.at===this.rejoin.at && table.at<=this.since && now-table.at<7200000 &&
          events.filter(v=>v.kind==='table'&&v.at===this.rejoin.at).length===1 &&
          now-events.at(-1).at<40000,'续接目标与当前牌桌不符，或日志已过期');
        const start=events.slice(offset,offset+2);
        if(this.sanma) {
          const expected=sanmaTicket(start);
          guard(this.rejoin.profile===expected.profile && this.rejoin.opening===expected.opening,
            '续接目标与当前银之间三人南不符');
        } else guard(this.format==='hanchan' && table.silverSouth===true &&
          rejoinTicket(start,this.strategy).opening===this.rejoin.opening,'续接目标与当前银之间四人南不符');
        this.handoff=events.length-1-offset;
      }
      if (!table) {
        guard(!this.resume,'没有可恢复的练习局');
        return {state:'wait'};
      }
      if(this.rejoin===null && !this.resume && table.at<this.since) return {state:'wait'};
      const valid=table.fresh && table.count===4 && Number.isInteger(table.me) &&
        table.me>=0 && table.me<4 && table.format===this.format;
      if(this.sanma) {
        guard(table.fresh && table.silverSanma===true && table.count===3 && table.format==='sanma' &&
          Number.isInteger(table.me) && table.me>=0 && table.me<3 &&
          !table.rankedSouth && !table.silverEast && !table.practice,
          '只接新开的银之间三人南，不接其他牌桌或重连');
      } else if(this.ranked) {
        const east=this.format==='east';
        const matches=east?table.silverEast===true&&!table.rankedSouth:table.rankedSouth===true&&!table.silverEast;
        guard(valid && matches && !table.practice && !table.trainingClock,east?
          '仅接新开的银之间四人东，不接其他房间、南场或重连':
          '仅支持新开的段位场四人南，不接东风、三麻、友人场、比赛场或重连');
      } else {
        guard(valid && table.practice && !table.rankedSouth,'只允许新开的四人练习桌，另外三席必须全部是电脑');
        guard(table.trainingClock,'请选择 300 + 0 秒的人机练习桌');
      }
      guard(this.rejoin!==null || this.resume || events.filter(e=>e.kind==='table' && e.at>=this.since).length===1,'启动后出现多桌记录');
      guard(!this.resume || events.at(-1).at>now-300000,'没有可恢复的练习局');
      this.bound={file,offset,at:table.at};
    }
    guard(this.bound.file===file && this.bound.offset===offset && table?.at===this.bound.at,'换桌或日志切换');
    const a=events.slice(offset);
    guard(a.length<12000,'本桌记录异常');
    if (this.prior && this.saved!==events) {
      guard(a.length>=this.prior.length && JSON.stringify(a.slice(0,this.prior.length))===this.prefix,'日志出现回退或改写');
    }
    let lastAt=table.at, round=0, start=-1, lastEnd=null,opening=null;
    for (let i=0;i<a.length;i++) {
      const ev=a[i];
      guard(Number.isSafeInteger(ev.at) && ev.at>=lastAt && ev.at<=now+1000,'记录时间异常');
      lastAt=ev.at;
      if (i===0) continue;
      guard(boundary(this.format,opening,lastEnd)!=='final','已结束的牌桌出现新记录');
      if (ev.kind==='start') {
        guard(start<0,'上一局结算缺失');
        if(this.sanma) {
          guard(ev.scores.length===3 && ev.left===54 && [0,1,2].includes(ev.wind) &&
            [0,1,2].includes(ev.dealer) && ev.tiles.length===(ev.dealer===table.me?14:13) &&
            ev.scores.every(n=>n>=0) && ev.scores.reduce((x,y)=>x+y,0)+1000*ev.sticks===105000,
            '三麻起手点数、人数或牌山不符');
          if(round===0)guard(ev.wind===0 && ev.dealer===0 && ev.honba===0 && ev.sticks===0 &&
            ev.scores.every(n=>n===35000),'缺少三麻东一局起手');
        }
        if((this.format==='hanchan'||this.format==='east') && round===0)
          guard(ev.wind===0 && ev.dealer===0 && ev.honba===0 && ev.sticks===0 &&
            ev.scores.every(n=>n===25000),'缺少完整对局的东一局起手');
        if (lastEnd?.scores)
          guard(lastEnd.scores.every((n,i)=>n===ev.scores[i]),'前后两局分数不连续');
        start=i;opening=ev;round++;lastEnd=null;
      }
      else {
        guard(start>=0 && (['meld','discard','draw','kan','end'].includes(ev.kind) ||
          (this.sanma&&ev.kind==='kita')),'重连、断档或未知记录');
        if(this.sanma)guard(ev.kind==='end'?
          (ev.winners.every(n=>n>=0 && n<3) && (ev.result==='abort'||ev.scores?.length===3)):
          (Number.isInteger(ev.seat) && ev.seat>=0 && ev.seat<3),'三麻座位或结算异常');
        if (ev.kind==='end') {lastEnd=ev;start=-1;}
      }
    }
    if (this.saved!==events) {
      this.prior=a;this.prefix=JSON.stringify(a);this.saved=events;
    }
    if (this.pending && a.length>this.pending.index+1) {
      const {turn,index,waitingChi}=this.pending,next=a[index+1];
      if (waitingChi) {
        const e=a[index];
        guard(next.seat!==table.me || next.kind==='draw','未选组合时出现本家意外动作');
        if(next.kind==='draw') {
          guard(next.seat===table.me && next.op?.seat===table.me && next.tile &&
            next.op.list.some(o=>o.type===1) && next.at>=e.at+e.op.fixed+e.op.extra-1200,
            '未能核对吃牌超时后的本家摸牌');
          this.ack='未选吃牌组合，已确认超时后摸牌';
        }
        else this.ack=checkNext(turn,next,table.me);
      }
      else this.ack=this.sanma?this.sanma.next(turn,next,table.me):checkNext(turn,next,table.me);
      this.pending=null;
    }
    const e=a.at(-1),age=now-e.at;
    const base={round,roundLabel:roundLabel(opening),index:a.length-1,ack:this.ack||'',score:e.scores?.[table.me]??null};
    const finish=boundary(this.format,opening,e);
    if(this.rejoin!==null && base.index===this.handoff) {
      guard(finish==='open' && age<40000,'目标桌已经结算或停止更新');
      // Do not replay a human's pending click, menu or discard at handoff.
      return {...base,state:'idle'};
    }
    if (finish==='final' || (finish==='possible' && age>=38000)) {
      const rank=e.scores?1+e.scores.filter((n,i)=>n>base.score||(n===base.score && i<table.me)).length:null;
      return {...base,state:'done',result:e.result,won:e.winners.includes(table.me),scores:e.scores||[],
        estimated:finish==='possible',rank};
    }
    if (start<0) {
      guard(age<55000,'未等到下一局开局记录');
      return {...base,state:'settling',result:lastEnd?.result||'opening'};
    }
    if (!e.op) {
      guard(age<(this.ranked?40000:28000),'牌局日志长时间没有更新');
      return {...base,state:'idle'};
    }
    if (this.pending?.sent) {
      guard(this.pending.index===base.index && age<35000,'未收到操作回执，禁止重复点击');
      return {...base,state:'pending'};
    }
    const remaining=timeLeft(e,table.me,age,this.ranked);
    const hand={me:table.me,format:table.format,events:a.slice(start)};
    const locked=hand.events.some(ev=>ev.kind==='discard'&&ev.seat===table.me&&ev.riichi);
    if (locked && e.kind==='draw' && e.seat===table.me &&
        (e.op.list.length===0 || (e.op.list.length===1 && e.op.list[0].type===1))) {
      guard(age<10000,'立直后的自动摸切未生效');
      return {...base,state:'idle'};
    }
    if(!this.pending) {
      try {this.pending={index:base.index,turn:this.sanma?this.sanma.decision(hand):decision(hand,this.ranked,this.strategy)};}
      catch(err) {
        if(err instanceof Refusal||!this.strategy?.label)throw err;
        throw new Refusal(this.strategy.label+' 无法核对局面或合法动作，已停止，请手动接管');
      }
    }
    guard(this.pending.index===base.index,'同一操作状态发生改变');
    return {...base,state:'turn',...this.pending.turn,age,remaining};
  }
}

// Reuse sanitized events only for byte-for-byte appends at a complete line
// boundary. Keep a digest rather than a second copy of the private log.
// A rewrite still goes through the full parser and Session's prefix check.
function readSnapshot(file,bytes,ids,prior,players=4) {
  guard(!bytes.length || bytes[bytes.length-1]===10,'日志末行不完整');
  const digest=createHash('sha256');
  let offset=0;
  if (prior && prior.file===file && bytes.length>=prior.size) {
    digest.update(bytes.subarray(0,prior.size));
    if(digest.copy().digest('hex')===prior.digest)offset=prior.size;
    digest.update(bytes.subarray(prior.size));
  } else digest.update(bytes);
  const tail=Array.from(decodeRecords(bytes.toString('utf8',offset),ids,players));
  const events=offset?prior.events.concat(tail):tail;
  return {file,size:bytes.length,digest:digest.digest('hex'),events};
}
class Feed {
  constructor(options={},sanma=null) {
    this.session=new Session(options,sanma);this.data=source();this.events=[];this.tailSince=0;
  }
  poll() {
    const file=this.data.files().at(-1);
    if (!file) return this.session.update([],Date.now(),'');
    const st=fs.statSync(file);
    guard(st.size<128*1024*1024,'单个日志过大，请重新启动牌谱助手后再开桌');
    const key=[file,st.size,st.mtimeMs,st.ctimeMs,st.ino].join('|');
    if (key!==this.key) {
      const bytes=fs.readFileSync(file);
      if(bytes.length!==st.size)return {state:'busy'};
      if (bytes.length && bytes[bytes.length-1]!==10) {
        this.tailSince=this.tailSince||Date.now();
        guard(Date.now()-this.tailSince<1600,'日志末行不完整');
        return {state:'busy'};
      }
      const snapshot=readSnapshot(file,bytes,this.data.ids,this.snapshot,this.session.sanma?3:4);
      const after=fs.statSync(file);
      if (st.size!==after.size||st.mtimeMs!==after.mtimeMs||
          st.ctimeMs!==after.ctimeMs||st.ino!==after.ino) return {state:'busy'};
      this.snapshot=snapshot;this.events=snapshot.events;this.key=key;this.tailSince=0;
    }
    return this.session.update(this.events,Date.now(),file);
  }
}

module.exports={Session,Feed,decision,checkNext,Refusal,readSnapshot,rejoinTicket,sanmaTicket};
