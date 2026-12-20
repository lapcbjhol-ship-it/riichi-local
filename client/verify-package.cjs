'use strict';
// Test only the packaged Node component against a private artificial
// four-player log. No desktop access and no real account data.
const {spawn,execFileSync}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path'), fs=require('node:fs');
const readline=require('node:readline');
const assert=require('node:assert/strict');
const east=process.argv.includes('--silver-east');
const mix=process.argv.includes('--mix');
assert.ok(!mix||!east);
const ranked=east||mix||process.argv.includes('--ranked');
const release=path.resolve(process.argv.slice(2).find(v=>!v.startsWith('--')) ||
  path.join(__dirname,'../artifacts',east?'silver-east-check':ranked?'ranked-check':'client-check'));
const out=path.resolve(__dirname,'../artifacts/qa');
fs.mkdirSync(out,{recursive:true});
const home=fs.mkdtempSync(path.join(out,'package-'));
fs.mkdirSync(path.join(home,'log'));
const log=path.join(home,'log','gamedata-20000101-123456.log');
fs.copyFileSync(path.join(release,'decision.cjs'),path.join(home,'decision.cjs'));
if(mix)fs.writeFileSync(path.join(home,'strategy.txt'),'mix50\n');
if(ranked){
  fs.mkdirSync(path.join(home,'mortal'));
  for(const f of ['582500.onnx','encoder.wasm','onnxruntime_binding.node','onnxruntime.dll']){
    const src=path.join(release,'mortal',f),dest=path.join(home,'mortal',f);
    try {fs.linkSync(src,dest);}catch {fs.copyFileSync(src,dest);}
  }
}
fs.writeFileSync(path.join(home,'config.json'),JSON.stringify({majsoul_account_ids:[5023791]}));
fs.writeFileSync(log,'');
const client=spawn(process.execPath,east?['decision.cjs','--ranked','--silver-east']:ranked?['decision.cjs','--ranked']:['decision.cjs'],{cwd:home,env:{...process.env,MAHJONG_HELPER_HOME:home},
  stdio:['pipe','pipe','pipe'],windowsHide:true});
const lines=readline.createInterface({input:client.stdout,crlfDelay:Infinity});
const watchdog=setTimeout(()=>client.kill(),25000);
const ticketPath=path.join(home,'运行记录','银之间续接.json');
function rejoinState(expected) {
  const result=execFileSync(process.execPath,['decision.cjs','--ranked','--silver-rejoin'],{
    cwd:home,input:'poll\n',encoding:'utf8',timeout:6000,windowsHide:true,
    env:{...process.env,MAHJONG_HELPER_HOME:home}
  });
  const frame=JSON.parse(result);
  assert.equal(frame.profile,'silver-rejoin');
  assert.equal(frame.state,expected,frame.reason);
  assert.ok(!frame.action);
}
async function query(state,object,request='poll'){
  if (object)fs.appendFileSync(log,JSON.stringify({level:'INFO',time:new Date().toISOString(),message:JSON.stringify(object)})+'\n');
  const next=once(lines,'line');client.stdin.write(request+'\n');
  const [s]=await next;
  assert.doesNotMatch(s,/5023791|PRIVATE|access_token/);
  const frame=JSON.parse(s);
  assert.equal(frame.state,state,frame.reason);
  assert.equal(frame.profile,east?'silver-east':ranked?'ranked-south':'practice');
  if(ranked)assert.equal(frame.strategyId,mix?'mix50':'582500');
  if(mix && state==='turn')assert.ok(['582500','原版'].includes(frame.branch));
  else assert.equal(frame.branch,undefined);
  assert.ok(!('seed' in frame));
  return frame;
}
(async()=>{
  try {
    await query('wait');
    // A user changing the preference must not switch a running match or its report.
    if(ranked)fs.writeFileSync(path.join(home,'strategy.txt'),'classic\n');
    await query('wait',{account_id:5023791,access_token:'PRIVATE'});
    const seats=[5023791,5023792,5023793,5023794];
    await query('settling',ranked?{is_game_start:false,players:seats.map(account_id=>({account_id,nickname:'PRIVATE'})),
      seat_list:seats,robots:[],game_config:{category:2,meta:{room_id:0,mode_id:east?5:6,contest_uid:0},
        mode:{mode:east?1:2,ai:false,detail_rule:{time_fixed:0,time_add:0,dora_count:0,init_point:0,fandian:0}}}}:
      {is_game_start:false,players:[{account_id:5023791,nickname:'PRIVATE'}],
      seat_list:[5023791,32,33,34],robots:[32,33,34].map(account_id=>({account_id})),
      game_config:{category:1,meta:{room_id:82353},mode:{mode:2,ai:true,detail_rule:{
        time_fixed:300,time_add:0,dora_count:3,shiduan:1,can_jifei:true,init_point:25000,fandian:30000
      }}}});
    const f=await query('turn',{ju:0,chang:0,ben:0,liqibang:0,doras:['1p'],
      scores:[25000,25000,25000,25000],left_tile_count:69,
      tiles:'1m 2m 3m 4m 5m 6m 1s 2s 3s 6p 7p 8p 4z 4z'.split(' '),
      operation:{seat:0,time_fixed:ranked?8000:303000,time_add:ranked?20000:0,operation_list:[{type:1},{type:8}]}});
    assert.equal(f.type,8);
    if(ranked && !east) {
      const ticket=JSON.parse(fs.readFileSync(ticketPath,'utf8'));
      assert.deepEqual(Object.keys(ticket).sort(),mix?['at','opening','seed','strategyId']:['at','opening']);
      assert.match(ticket.opening,/^[a-f0-9]{64}$/);
      assert.ok(Number.isSafeInteger(ticket.at));
      rejoinState('stop'); // The settings were changed to classic.
      fs.writeFileSync(path.join(home,'strategy.txt'),mix?'582500\n':'mix50\n');
      rejoinState('stop'); // No switching between pure and mixed at handoff.
      fs.writeFileSync(path.join(home,'strategy.txt'),mix?'mix50\n':'582500\n');
      rejoinState('idle'); // An already visible turn must not be repeated.
      if(mix){
        assert.equal(ticket.strategyId,'mix50');
        assert.match(ticket.seed,/^[0-9a-f]{32}$/);
        for(const seed of ['bad',undefined,(ticket.seed[0]==='a'?'b':'a')+ticket.seed.slice(1)]) {
          fs.writeFileSync(ticketPath,JSON.stringify({...ticket,seed}));
          rejoinState('stop');
        }
      }
      fs.writeFileSync(ticketPath,JSON.stringify({...ticket,opening:'0'.repeat(64)}));
      rejoinState('stop');
      fs.writeFileSync(ticketPath,JSON.stringify(ticket));
      fs.writeFileSync(path.join(home,'strategy.txt'),'classic\n');
    } else assert.ok(!fs.existsSync(ticketPath));
    const repeated=await query('turn');
    assert.equal(repeated.index,f.index);
    assert.equal(repeated.branch,f.branch);
    if (ranked) {
      assert.ok(f.remaining>0 && f.remaining<=28000);
      await query('pending',null,'sent');
      await query('pending');
    }
    const done=await query('done',{hules:[{seat:0,hand:'PRIVATE'}],scores:[121000,-7000,-7000,-7000]});
    assert.equal(done.rank,1);
    assert.equal(done.ack,'已核对');
    if(ranked && !east)assert.deepEqual(JSON.parse(fs.readFileSync(ticketPath,'utf8')),{closed:true});
    const summary=await query('review',null,'review');
    assert.equal(summary.matched,1);assert.equal(summary.total,1);
    for(const file of [summary.html,summary.file]){
      assert.equal(path.basename(file),file);
      const contents=fs.readFileSync(path.join(home,'运行记录',file),'utf8');
      assert.match(contents,/自摸/);
      if(mix){
        assert.match(contents,/五五混合/);
        assert.match(contents,/建议来源/);
        assert.ok(contents.includes(file.endsWith('.html')?'（'+f.branch+'）':'"'+f.branch+'"'));
        assert.doesNotMatch(contents,/\b[a-f0-9]{32}\b/);
      } else if(ranked)assert.match(contents,/Mortal V4 582500/);
      assert.doesNotMatch(contents,/502379[1-4]|82353|PRIVATE|access_token|account_id|nickname|seat_list/);
      if(file.endsWith('.html'))assert.match(contents,east?/银之间四人东/:ranked?/段位四人南/:/人机练习/);
    }
    await query('done');
    console.log((mix?'五五混合':ranked?'段位':'人机')+'打包组件通过模拟日志、去标识化、终局锁定及两种复盘文件测试。');
  }finally{
    clearTimeout(watchdog);
    client.stdin.end();lines.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
