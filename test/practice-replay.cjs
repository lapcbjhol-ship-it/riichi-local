'use strict';

// Offline round trip. Derive a practice-style event stream from simulated
// game records and compare the local adapter with a separate AI that receives
// the native events directly. No user profile, client or private log is read.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const M=require('@kobalab/majiang-core');
const {classes,rules}=require('../lib/engine');
const {event}=require('../lib/input');
const {evaluate}=require('../lib/practice');
const {handTiles,meldTiles}=require('../lib/replay');
const swap=p=>p[1]+p[0];
const directions=['','+','=','-'];

function allowed(player,msg,me){
  const choices=[];
  const offer=(type,combos=[])=>choices.push({type,combination:combos.map(a=>a.join('|'))});
  const sp=player.shoupai, l=player._menfeng;
  const draw=msg.zimo||msg.gangzimo;
  if (draw?.l===l) {
    offer(1);
    if (player.allow_hule(sp,null,!!msg.gangzimo))offer(8);
    if (player.allow_pingju(sp))offer(10);
    const ready=player.allow_lizhi(sp);
    if(ready)offer(7,ready.map(p=>[swap(p)]));
    const kans=player.get_gang_mianzi(sp);
    if (kans.some(m=>/[+=-]/.test(m)))offer(6);
    if (kans.some(m=>!/[+=-]/.test(m)))offer(4);
  }
  else if (msg.fulou?.l===l && !/\d{4}/.test(msg.fulou.m)) offer(1);
  else if (msg.dapai&&msg.dapai.l!==l) {
    const p=msg.dapai.p.slice(0,2)+directions[(4+msg.dapai.l-l)%4];
    if (player.allow_hule(sp,p))offer(9);
    for (const [type,method] of [[2,'get_chi_mianzi'],[3,'get_peng_mianzi'],[5,'get_gang_mianzi']]){
      const calls=player[method](sp,p);
      if (calls.length)offer(type,calls.map(m=>meldTiles(m).filter(t=>!t.claimed).map(t=>swap(t.tile))));
    }
  }
  else if(msg.gang&&msg.gang.l!==l && /[+=-]\d$/.test(msg.gang.m)) {
    const m=msg.gang.m;
    const p=m[0]+m.at(-1)+directions[(4+msg.gang.l-l)%4];
    if(player.allow_hule(sp,p,true))offer(9);
  }
  return choices.length?{seat:me,time_fixed:300000,time_add:0,operation_list:choices}:undefined;
}

function runHand(paipu,h,me=0,key='full',observe=null){
  const log=paipu.log[h], q=log[0].qipai;
  const dealer=(paipu.qijia+q.jushu)%4, mine=(me+4-dealer)%4, seat=l=>(dealer+l)%4;
  const player=new classes[key]();
  const options=rules('hand'),events=[],oracle=[];
  player.action({kaiju:{id:me,rule:options,qijia:paipu.qijia,player:['A','B','C','D'],title:'simulation'}});
  player.action({qipai:{...q,shoupai:q.shoupai.map((s,l)=>l===mine?s:'')}});
  const base=handTiles(M.Shoupai.fromString(q.shoupai[mine])).map(swap);
  const doras=[swap(q.baopai)];
  for(let i=1;i<log.length;i++) {
    const msg=structuredClone(log[i]);
    if(msg.hule || msg.pingju || msg.kaigang)continue;
    const a=msg.zimo||msg.gangzimo||msg.fulou||msg.dapai||msg.gang;
    const owner=seat(a.l);
    const draw=msg.zimo||msg.gangzimo;
    const row={seat:owner};
    if (log[i+1]?.kaigang) {
      player.action(log[i+1]);
      doras.push(swap(log[i+1].kaigang.baopai));
      row.doras=doras.slice();
    }
    if(draw) {
      if (i===1) {
        assert.equal(draw.l,0);
        if(mine===0) base.push(swap(draw.p));
        Object.assign(row,{ju:dealer,chang:q.zhuangfeng,ben:q.changbang,liqibang:q.lizhibang,
          scores:[0,1,2,3].map(s=>q.defen[(s+4-dealer)%4]),tiles:base,doras:doras.slice(),left_tile_count:69});
      }else{
        row.left_tile_count=player.shan.paishu-1;
        row.tile=owner===me?swap(draw.p):'';
      }
      if(owner!==me)draw.p='';
    }else if(msg.dapai) {
      Object.assign(row,{tile:swap(a.p),moqie:a.p.includes('_'),is_liqi:a.p.includes('*')});
    }else if(msg.fulou) {
      const group=meldTiles(a.m),direction=directions.indexOf(a.m.match(/[+=-]/)[0]);
      group.sort((x,y)=>Number(x.claimed)-Number(y.claimed));
      row.tiles=group.map(x=>swap(x.tile));
      row.froms=group.map(x=>x.claimed?(owner+direction)%4:owner);
      row.type=group.length===4?2:(new Set(row.tiles.map(t=>t.replace('0','5'))).size===1?1:0);
    }else if(msg.gang) {
      row.tiles=(/[+=-]/.test(a.m)?a.m.at(-1):a.m[1])+a.m[0];
      row.type=/[+=-]/.test(a.m)?2:3;
    }
    player.action(msg,answer=>{
      const operation=allowed(player,msg,me);
      if(operation) {
        row.operation=operation;
        oracle.push({event:events.length,answer:answer||{},sp:handTiles(player.shoupai).map(swap)});
      }
    });
    const converted=event(JSON.stringify({level:'INFO',time:'2026-01-01T00:00:00Z',message:JSON.stringify(row)}),new Set());
    assert(converted && converted.kind!=='unknown');
    events.push(converted);
  }
  const winners=log.filter(t=>t.hule).map(t=>seat(t.hule.l));
  const outcome=winners.length?'win':log.at(-1).pingju?.name==='荒牌平局'?'draw':'abort';
  events.push({kind:'end',result:outcome,winners});
  const result=evaluate({me,events},key);
  assert.equal(result.decisions.length,oracle.length);
  for(let i=0;i<oracle.length;i++){
    const {event,answer,sp}=oracle[i],d=result.decisions[i];
    assert.equal(d.event,event);assert.deepEqual(d.hand,sp);
    if(answer.dapai){
      assert.equal(d.tile,swap(answer.dapai));
      assert.equal(d.fromDraw,answer.dapai.includes('_'));
      assert.equal(d.action,answer.dapai.includes('*')?'立直':'打');
      assert.equal(sp[d.position-1],d.tile);
    }
    else if(answer.fulou||answer.gang) assert.equal(d.meld,answer.fulou||answer.gang);
    else if(answer.hule) assert.equal(d.action,['draw','start'].includes(events[event].kind)?'自摸':'荣和');
    else if(answer.daopai && d.legal.includes(10)) assert.equal(d.action,'九种九牌');
    else assert.equal(d.action,'过');
  }
  if(observe) observe({me,events,decisions:result.decisions});
  return result.decisions;
}
function runFiles(folder,limit=1) {
  const counts={hands:0,decisions:0,actions:{},confirmed:0,unknown:0};
  const files=folder?fs.readdirSync(folder).filter(n=>/^\d+\.json$/.test(n)).sort().slice(0,limit).map(n=>path.join(folder,n)):
    [path.resolve(__dirname,'../测试结果/第一场完整牌谱.json')];
  assert(files.length);
  for(const file of files){
    const {paipu,options}=JSON.parse(fs.readFileSync(file));
    for(let i=0;i<paipu.log.length;i++){
      try{
        const decisions=runHand(paipu,i,0,options.players[0]);
        counts.hands++;counts.decisions+=decisions.length;
        for(const d of decisions) {
          counts.actions[d.action]=(counts.actions[d.action]||0)+1;
          if (d.match==null) counts.unknown++;
          else {
            assert.equal(d.match,true,JSON.stringify({event:d.event,action:d.action,tile:d.tile,meld:d.meld,recorded:d.played}));
            counts.confirmed++;
          }
        }
      }catch(e){console.error(path.basename(file),'hand',i+1);throw e;}
    }
  }
  return counts;
}
if (require.main===module)console.log(runFiles(process.argv[2],Number(process.argv[3]||1)));
module.exports={runHand,runFiles};
