'use strict';
// End-to-end Windows integration test. Build the actual player, bridge,
// image reader and menu matcher WITHOUT Desktop.cs or any native input.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process');
const {createInterface}=require('node:readline');
const {once}=require('node:events');
const {runHand}=require('../test/practice-replay.cjs');
const {practiceDisplay}=require('../lib/practice');
const root=path.resolve(__dirname,'..');
const sanma=process.argv.includes('--silver-sanma');
const profile=path.resolve(process.argv.slice(2).find(a=>!a.startsWith('--'))||
  path.join(root,sanma?'artifacts/silver-sanma-check':'artifacts/ranked-check'));
const clock=(seat,type,operation_list)=>({seat,time_fixed:type==='start'?8000:5000,time_add:20000,operation_list});
const players=[50111,50222,50333,50444];
function table() {
  return {seat_list:players,players:players.map(account_id=>({account_id})),robots:[],is_game_start:false,
    game_config:{category:2,meta:{mode_id:6,room_id:0,contest_uid:0},
      mode:{mode:2,ai:false,detail_rule:{init_point:0,fandian:0,dora_count:0,time_fixed:0,time_add:0}}}};
}
function raceCase(){
  const tiles='1m 2m 3m 4m 5m 6m 1s 2s 3s 6p 7p 8p 4z'.split(' ');
  return {me:1,turns:0,first:[table(),{ju:0,chang:0,ben:0,liqibang:0,tiles,left_tile_count:69,
    scores:[25000,25000,25000,25000],doras:['1p']},{seat:0,tile:'7m',is_liqi:false,moqie:false,
    operation:clock(1,'discard',[{type:2,combination:['5m|6m']}])}],
    steps:[{tiles,buttons:[0,2],x:.316,y:.758,race:true,after:[
      {hules:[{seat:2}],scores:[-7000,25000,57000,25000]}]}]};
}
function duringDelay(){
  const s=raceCase();
  s.first[1].tiles='1m 2m 3m 4m 5m 6m 7p 8p 1z 1z 2s 2s 5s'.split(' ');
  Object.assign(s.first[2],{tile:'1z',operation:{...clock(1,'discard',[{type:3,combination:['1z|1z']}]),time_add:0}});
  s.advance=s.steps[0].after;s.steps=[];
  return s;
}
function choosePon(){
  const s=raceCase();
  const tiles='2m 3m 6m 8m 4p 4p 0p 1s 4s 0s 5s 6s 2z'.split(' ');
  Object.assign(s.first[1],{tiles,doras:['2p']});
  const calls=[{type:2,combination:['4s|6s']},{type:3,combination:['0s|5s']}];
  Object.assign(s.first[2],{tile:'5s',operation:{...clock(1,'discard',calls),time_add:0}});
  // Another player wins the discard after we have clicked pon.
  Object.assign(s.steps[0],{tiles,buttons:[0,3,2],x:.316-.268,race:false,kind:'discard',action:'碰'});
  s.turns=1;s.checkPon=true;
  return s;
}
function chooseChi(red,reverse){
  const s=raceCase(),end=s.steps[0].after;
  const tiles=(red?'2m 3m 4m 5m 6m 2p 0p 5p 7p 0s 5s 6s 6s':'2m 6m 7m 2p 0p 5p 8p 2s 3s 5s 6s 8s 8s').split(' ');
  const tile=red?'4s':'7s',pairs=red?[['0s','6s'],['5s','6s']]:[['5s','6s'],['6s','8s']];
  const hand=tiles.slice();
  for(const t of pairs[0])hand.splice(hand.indexOf(t),1);
  const index=red?8:6;
  Object.assign(s.first[1],{tiles,doras:['2p']});
  const calls=[{type:2,combination:pairs.map(p=>p.join('|'))}];
  Object.assign(s.first[2],{tile,operation:{...clock(1,'discard',calls),time_add:0}});
  const meld={type:0,seat:1,tiles:[...pairs[0],tile],froms:[1,1,0],
    operation:{...clock(1,'meld',[{type:1,combination:['4s','7s']}]),time_add:0}};
  const button={tiles,kind:'discard',action:'吃'};
  s.steps=[{...button,buttons:[0,2],x:.316-.268,y:.758,after:[]},
    {...button,pairs:reverse?pairs.slice().reverse():pairs,x:reverse?.074:-.111,y:.713,after:[meld]},
    {tiles:hand,kind:'meld',action:'打',x:-.64+.08765*index,y:.918,after:[
      {seat:1,tile:hand[index],is_liqi:false,moqie:false},...end]}];
  s.turns=2;s.checkChi=true;
  return s;
}
function chooseCircles(reverse,ambiguous=false){
  const s=raceCase(),end=s.steps[0].after;
  const tiles='5m 6m 8m 1p 3p 3p 4p 5p 6p 7p 7p 2s 2s'.split(' ');
  const tile='4p',pairs=[['3p','5p'],['5p','6p']];
  Object.assign(s.first[1],{tiles,doras:['5p']});
  const calls=[{type:2,combination:pairs.map(p=>p.join('|'))}];
  Object.assign(s.first[2],{tile,operation:{...clock(1,'discard',calls),time_add:0}});
  const button={tiles,kind:'discard',action:'吃'};
  s.steps=[{...button,buttons:[0,2],x:.316-.268,y:.758,after:[]}];
  s.turns=2;
  if(ambiguous) {
    const draw={seat:1,tile:'1z',left_tile_count:68,
      operation:{...clock(1,'draw',[{type:1}]),time_add:0}};
    s.afterPicker=[draw];
    s.steps.push({tiles:[...tiles,'1z'],kind:'draw',action:'打',separate:true,
      pickerBeforeDraw:{tiles,pairs:[pairs[0],pairs[0]]},
      x:-.64+.08765*13+.0276,y:.918,after:[
        {seat:1,tile:'1z',is_liqi:false,moqie:true},...end]});
  } else {
    const hand=tiles.filter(t=>!pairs[1].includes(t));
    const meld={type:0,seat:1,tiles:[...pairs[1],tile],froms:[1,1,0],
      operation:{...clock(1,'meld',[{type:1,combination:['4p','7p']}]),time_add:0}};
    s.steps.push({...button,pairs:reverse?pairs.slice().reverse():pairs,x:reverse?-.111:.074,y:.713,after:[meld]},
      {tiles:hand,kind:'meld',action:'打',x:-.64+.08765*3,y:.918,after:[
        {seat:1,tile:'1p',is_liqi:false,moqie:false},...end]});
    s.checkChi=true;
  }
  return s;
}
function rowOf(e,forced){
  const b={seat:e.seat,doras:e.doras};
  if(e.op){
    b.operation=clock(0,e.kind,forced?[]:e.op.list.map(o=>({type:o.type,combination:o.combos.map(p=>p.join('|'))})));
    b.operation.time_add=0; // Exercise the whole half-game with no time bank.
  }
  switch(e.kind){
    case 'start':return {...b,ju:e.dealer,chang:e.wind,ben:e.honba,liqibang:e.sticks,tiles:e.tiles,
      scores:e.scores,left_tile_count:e.left};
    case 'draw':return {...b,tile:e.tile,left_tile_count:e.left};
    case 'discard':return {...b,tile:e.tile,is_liqi:e.riichi,moqie:e.tsumogiri};
    case 'meld':return {...b,tiles:e.tiles,froms:e.froms,type:e.type};
    case 'kan':return {...b,tiles:e.tile,type:e.type};
    case 'end':
      if(e.result==='win')return {hules:e.winners.map(seat=>({seat})),scores:e.scores,...(e.last?{gameend:true}:{})};
      if(e.result==='draw')return {gameend:e.last,scores:[{old_scores:e.scores,delta_scores:[0,0,0,0]}]};
      return {allplayertiles:[]};
  }
  throw Error('unexpected event');
}
function fullCase(){
  const {paipu}=JSON.parse(fs.readFileSync(path.join(root,'测试结果/第一场完整牌谱.json')));
  const job={me:0,first:[table()],turns:0,steps:[]};
  let rows=job.first;
  function add(cue){const after=[];job.steps.push({...cue,after});rows=after;}
  for(let h=0;h<paipu.log.length;h++)runHand(paipu,h,0,'full',({events,decisions})=>{
    const next=paipu.log[h+1]?.[0]?.qipai;
    events.at(-1).scores=next?[0,1,2,3].map(s=>next.defen[(s+4-next.jushu)%4]):paipu.defen;
    events.at(-1).last=!next;
    let locked=false;
    for(const [i,e]of events.entries()){
      if(e.kind==='discard'&&e.seat===0&&e.riichi)locked=true;
      const d=decisions.find(d=>d.event===i);
      const forced=d && locked && d.legal.length===1 && d.legal[0]===1;
      rows.push(rowOf(e,forced));
      if(!d||forced)continue;
      job.turns++;
      const choice=practiceDisplay(d,e.kind==='start');
      const cue={tiles:choice.hand,separate:['draw','start'].includes(e.kind),action:d.action,kind:e.kind};
      const buttons=[0,...d.legal.filter(t=>t!==1).reverse()];
      const x=-.64+.08765*(choice.position-1)+(cue.separate&&choice.position===choice.hand.length?.0276:0);
      if(d.action==='打'){add({...cue,x,y:.918});continue;}
      const key={'过':0,'吃':2,'碰':3,'立直':7,'自摸':8,'荣和':9}[d.action];
      assert.ok(buttons.includes(key));
      add({...cue,buttons,x:.316-.268*buttons.indexOf(key),y:.758});
      if(key===7)add({...cue,x,y:.918,declare:true});
      const pairs=e.op.list.find(o=>o.type===key)?.combos;
      if([2,3].includes(key)&&pairs.length>1)add({...cue,pairs,x:-.34+.25*(d.combo-1),y:.71});
    }
  });
  return job;
}
function northFixture() {
  const t=table();
  t.seat_list=t.seat_list.slice(0,3);t.players=t.players.slice(0,3);
  t.game_config.meta.mode_id=20;t.game_config.mode.mode=12;
  const base='1m 1m 9m 9m 2p 3p 4p 7s 8s 9s 1z 1z 1z'.split(' ');
  const start={ju:0,chang:0,ben:0,liqibang:0,tiles:base.concat('4z'),left_tile_count:54,
    scores:[35000,35000,35000],doras:['4p'],operation:clock(0,'start',[
      {type:1},{type:7,combination:['4z']},{type:11}])};
  const row=base.concat('3s');
  return {me:0,turns:3,first:[t,start],steps:[
    {tiles:start.tiles,separate:true,buttons:[0,7,11],x:-.22,y:.758,kind:'start',action:'拔北',
      after:[{seat:0,moqie:true,tile_state:0,doras:[],zhenting:false,tingpais:[]},
        {seat:0,tile:'3s',left_tile_count:53,doras:[],
          operation:clock(0,'draw',[{type:1},{type:7,combination:['3s']}])}]},
    {tiles:row,separate:true,buttons:[0,7],x:.048,y:.758,action:'立直',after:[]},
    {tiles:row,separate:true,declare:true,x:-.64+13*.08765+.0276,y:.918,action:'立直',
      after:[{seat:0,tile:'3s',moqie:true,is_liqi:true},{seat:1,tile:'',left_tile_count:52},
        {seat:1,tile:'9m',is_liqi:false,moqie:true,operation:clock(0,'discard',[{type:9}])}]},
    {tiles:base,buttons:[0,9],x:.048,y:.758,action:'荣和',
      after:[{hules:[{seat:0}],scores:[83000,-13000,35000]}]}
  ]};
}
async function run(job,name){
  const parent=path.join(root,'artifacts/qa');fs.mkdirSync(parent,{recursive:true});
  const dir=fs.mkdtempSync(path.join(parent,'virtual-'));
  const log=path.join(dir,'log/gamedata-20000101-120000.log');
  const ticket=path.join(dir,'运行记录','银之间三人南续接.json');
  fs.mkdirSync(path.dirname(log));fs.writeFileSync(log,job.rejoin?.opening||'');
  if(job.rejoin) {
    fs.mkdirSync(path.dirname(ticket));
    fs.writeFileSync(ticket,job.rejoin.ticket);
  }
  fs.writeFileSync(path.join(dir,'config.json'),JSON.stringify({majsoul_account_ids:[players[job.me]]}));
  fs.writeFileSync(path.join(dir,'cues.json'),JSON.stringify(job.steps.map(({after,...cue})=>cue)));
  fs.copyFileSync(path.join(profile,'decision.cjs'),path.join(dir,'decision.cjs'));
  // These fixed control/geometry cues are for the classic policy.
  if(sanma) {
    for(const name of ['worker.cjs','engine.py','libriichi3p.pyd','mortal3p.npz'])
      fs.copyFileSync(path.join(profile,name),path.join(dir,name));
  }else fs.writeFileSync(path.join(dir,'strategy.txt'),'classic\n');
  const csc=path.join(process.env.WINDIR,'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
  const exe=path.join(dir,'VirtualTable.exe');
  execFileSync(csc,['/nologo','/codepage:65001','/platform:x64','/warnaserror+','/optimize+',
    sanma?'/define:RANKED;SILVER_SANMA'+(job.rejoin?';REJOIN_SILVER':''):'/define:RANKED',
    '/r:System.Drawing.dll','/r:System.Web.Extensions.dll','/main:Practice.Desktop','/out:'+exe,
    'Safety.cs','Program.cs','Vision.cs','Tests.cs','Menu.cs','Bridge.cs',path.join(__dirname,'fixtures','SimulatedDesktop.cs')],
    {cwd:__dirname,stdio:'inherit',windowsHide:true});
  let prompted=0,early=false;
  const elapsed=[],continuations=[],slowFrames=[];
  const append=rows=>{
    if(rows.at(-1)?.operation)prompted=Date.now();
    if(rows.length)fs.appendFileSync(log,rows.map(row=>JSON.stringify({
      level:'INFO',time:new Date().toISOString(),message:JSON.stringify(row)})+'\n').join(''));
  };
  let n=0,started=false,checkpoint;
  const app=spawn(exe,[],{cwd:dir,env:{...process.env,MAHJONG_HELPER_HOME:dir},windowsHide:true,stdio:['pipe','pipe','pipe']});
  const out=createInterface({input:app.stdout,crlfDelay:Infinity}),trace=[];
  const timeout=setTimeout(()=>app.kill(),30000+job.steps.length*6500);
  app.stderr.setEncoding('utf8').on('data',s=>trace.push(s));
  out.on('line',line=>{
    trace.push(line);
    if(!started && job.rejoin && line.includes('三人南已核实')) {
      started=true;
      append(job.rejoin.after);
    }
    if(!started && line.includes('等待新桌')) {started=true;append(job.first);}
    if(job.afterPicker && line.includes('吃牌组合不明确') && !early) {
      early=true;
      setTimeout(()=>append(job.afterPicker),Math.max(0,prompted+5200-Date.now()));
    }
    if(job.advance && line.includes('动作目标') && !early){
      // The 1 s lower bound can put the first capture just 570 ms after
      // the prompt. The initial poll may already have used 300+ ms. Post
      // the competing win during the player's 135 ms pre-capture pause.
      early=true;setTimeout(()=>append(job.advance),60);
    }
    if(!/^SIM \d+$/.test(line))return;
    assert.equal(+line.slice(4),n);
    const step=job.steps[n++];
    if(sanma && !job.rejoin && n===1) {
      checkpoint={opening:fs.readFileSync(log),ticket:fs.readFileSync(ticket),after:step.after};
      assert.deepEqual(Object.keys(JSON.parse(checkpoint.ticket)).sort(),['at','opening','profile']);
    }
    if(step.action && step.kind!=='start' && !['过','自摸','荣和'].includes(step.action)) {
      const ms=Date.now()-prompted;
      if(step.pairs||step.declare)continuations.push(ms);
      else {
        elapsed.push(ms);
        if((n-1)%3===2)slowFrames.push(ms);
      }
    }
    if(n%25===0)console.log('模拟画面已核对',n,'/',job.steps.length);
    if(n===2 && !step.race)setTimeout(()=>append(step.after),500);
    else append(step.after);
    app.stdin.write('ok\n');
  });
  const [exit]=await once(app,'close');clearTimeout(timeout);out.close();
  fs.writeFileSync(path.join(dir,'trace.log'),trace.join('\n'));
  if(exit!==0)throw Error(trace.slice(-16).join('\n'));
  assert.equal(n,job.steps.length);
  assert.ok(trace.some(s=>s.includes(job.turns+' 个操作 · '+job.steps.filter(c=>!c.race).length+' 次点击')));
  assert.ok(trace.some(s=>s.includes('图表复盘')));
  assert.ok(fs.readdirSync(path.join(dir,'运行记录')).some(s=>s.endsWith('.html')));
  if(sanma) {
    assert.deepEqual(JSON.parse(fs.readFileSync(ticket)),{closed:true});
    const summary=job.rejoin?'续接后复算 · 一致 2 / 2':'整场复算 · 一致 3 / 3';
    assert.ok(trace.some(l=>l.includes(summary+' · 无法确认 0')));
    assert.equal(trace.some(l=>l.includes('  拔北')),!job.rejoin);
    for(const action of ['立直','荣和'])assert.ok(trace.some(l=>l.includes('  '+action)));
    assert.equal(continuations.length,1);
    console.log(name,'通过',job.turns,'次决策',n,'次模拟点击');
    return checkpoint;
  }
  if(job.advance)assert.ok(early && trace.some(l=>l.includes('未追加点击')) &&
    !trace.some(l=>l.includes('准备操作')||l.includes('Main 理')));
  if(job.turns){
    assert.equal(trace.filter(s=>s.includes('动作目标')).length,elapsed.length,'每次决策只选一个延迟');
    assert.ok(elapsed.length && elapsed.every(ms=>ms>=995 && ms<2050),'首次点击超出目标与调度容差');
    if(job.checkPon) {
      assert.ok(trace.some(s=>s.includes('他家优先和牌')));
      assert.equal(elapsed.length,1);
      console.log(name,'通过',elapsed[0],'毫秒',path.basename(dir));
      return;
    }
    if(job.afterPicker) {
      assert.ok(early);
      assert.ok(!trace.some(s=>s.includes('吃牌选组 ·')));
      assert.equal(continuations.length,0);
      assert.equal(elapsed.length,2);
      assert.equal(trace.filter(s=>s.includes('准备操作 Select')).length,0);
      assert.equal(trace.filter(s=>s.includes('未选吃牌组合，已确认超时后摸牌')).length,1);
      assert.equal(trace.filter(s=>s.includes('已核对 · 累计')).length,1);
      console.log(name,'通过',elapsed[0],elapsed[1],path.basename(dir));
      return;
    }
    assert.ok(continuations.length && continuations.every(ms=>ms<3050),'二次选牌耗时异常');
    if(job.checkChi) {
      assert.equal(continuations.length,1);
      assert.equal(trace.filter(s=>s.includes('吃牌选组 · 已核对 ·')).length,1);
      assert.equal(elapsed.length,2);
      assert.equal(trace.filter(s=>s.includes('已核对 · 累计')).length,2);
      console.log(name,'通过',elapsed[0],continuations[0],elapsed[1],path.basename(dir));
      return;
    }
    assert.ok(slowFrames.length,'需要覆盖单帧 100 毫秒的情况');
    elapsed.sort((a,b)=>a-b);
    console.log('模拟操作计时',JSON.stringify({n:elapsed.length,minimum:elapsed[0],median:elapsed[Math.floor(elapsed.length/2)],
      maximum:elapsed.at(-1),within:elapsed.filter(ms=>ms>=1000 && ms<=2000).length,
      slowFrames:slowFrames.length,slowMaximum:Math.max(...slowFrames),secondStepMs:continuations}));
  }
  console.log(name,'通过',job.turns,'次决策',n,'个候选位置',path.basename(dir));
}
(async()=>{
  if(sanma) {
    const job=northFixture();
    const rejoin=await run(job,'三麻拔北补牌后立直及荣和');
    return run({...job,turns:2,steps:job.steps.slice(1),rejoin},'三麻同桌续接，跳过拔北后立直及荣和');
  }
  for(const reverse of [false,true])
    await run(chooseCircles(reverse),'三五筒与五六筒'+(reverse?'反序':'正序'));
  await run(chooseCircles(false,true),'组合重复时不点选，收到下一次摸牌后正常出牌');
  if(process.argv.includes('--circles'))return;
  await run(raceCase(),'悬停时他家先和');
  await run(duringDelay(),'等待期间他家先和');
  await run(choosePon(),'吃碰同时出现时识别碰');
  for(const red of [false,true])for(const reverse of [false,true])
    await run(chooseChi(red,reverse),(red?'赤五六索与普通五六索':'五六索与六八索')+(reverse?'反序':'正序'));
  if(!process.argv.includes('--quick'))await run(fullCase(),'模拟四人南');
})().catch(err=>{console.error(err);process.exitCode=1;});
