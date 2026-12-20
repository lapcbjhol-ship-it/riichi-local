'use strict';

const M = require('@kobalab/majiang-core');
const {IDS,round,seatId} = require('./config');

function advance(b,event) {
  if (event.qipai) b.qipai(event.qipai);
  else if (event.zimo || event.gangzimo) b.zimo(event.zimo || event.gangzimo);
  else if (event.dapai) b.dapai(event.dapai);
  else if (event.fulou) b.fulou(event.fulou);
  else if (event.gang) b.gang(event.gang);
  else if (event.kaigang) b.kaigang(event.kaigang);
  else if (event.hule) b.hule(event.hule);
  else if (event.pingju) b.pingju(event.pingju);
  else throw Error('未知的回放事件');
}
function frameAt(p,h,k) {
  const log = p.log[h];
  if (!log || !log[k]) throw Error('回放位置超出范围');
  const b = new M.Board(p);
  for (let i=0;i<=k;i++) advance(b,log[i]);
  if (k===log.length-1) {
    b.last();
    if (h===p.log.length-1) {
      b.jieju(p);
      b.lizhibang = 0;
    }
  }
  return b;
}

function verifyReplay(p) {
  const expected = [25000,25000,25000,25000];
  let sticks=0;
  const requireValid = ok=>{if(!ok) throw Error('牌谱局间点数或牌序不一致');};
  for (const log of p.log) {
    const q = log[0].qipai;
    requireValid(q.lizhibang===sticks);
    const b = new M.Board(p);
    let paid=false;
    for (const event of log) {
      requireValid(!paid || event.hule);
      advance(b,event);
      if (event.qipai) {
        requireValid(b.defen.every((v,i)=>v===expected[i]));
        for (const sp of b.shoupai) requireValid(handTiles(sp).length===13);
      }
      if (event.hule || event.pingju) paid=true;
      requireValid(b.shan.paishu>=0 && b.shan.baopai.length<=5);
    }
    requireValid(paid);
    b.last();
    sticks=b.lizhibang;
    for (let i=0;i<4;i++) expected[i]=b.defen[i];
    requireValid(expected.reduce((a,b)=>a+b,0)+sticks*1000===100000);
  }
  const order = [0,1,2,3].map(l=>(l+p.qijia)%4).sort((a,b)=>expected[b]-expected[a]);
  expected[order[0]]+=sticks*1000;
  requireValid(order.every((id,i)=>p.rank[id]===i+1 && p.defen[id]===expected[id]));
  return true;
}

function handTiles(sp) {
  const groups = sp.toString().split(',')[0].match(/[mpsz]\d+/g)||[];
  return groups.flatMap(g=>[...g.slice(1)].map(d=>g[0]+d));
}
function meldTiles(m) {
  return (m.match(/\d[+=-]?/g)||[]).map(x=>({tile:m[0]+x[0],claimed:x.length>1}));
}
function normalize(t) { return t[0]+(Number(t[1])||5); }
function tileName(t) {
  if (!t) return '';
  return t[0]==='z'?' 东南西北白发中'[+t[1]]:(t[1]==='0'?'赤五':' 一二三四五六七八九'[+t[1]])+({m:'万',p:'筒',s:'索'}[t[0]]);
}
function meldName(m) {
  const parts = meldTiles(m);
  if (parts.length===4) return !/[+=-]/.test(m)?'暗杠':/[+=-]$/.test(m)?'明杠':'加杠';
  return new Set(parts.map(x=>normalize(x.tile))).size===1?'碰':'吃';
}
function xiangtingText(x){return x<0?'和牌形':x===0?'听牌':x+' 向听';}
function describe(e,ids) {
  const who=l=>IDS[ids[l]];
  if (e.qipai) return '配牌';
  if (e.zimo || e.gangzimo) {
    const v=e.zimo||e.gangzimo;
    return who(v.l)+(e.zimo?' 摸 ':' 岭上摸 ')+tileName(v.p);
  }
  if (e.dapai) {
    const {l,p}=e.dapai;
    return who(l)+(p.includes('*')?' 立直 · ':' ')+(p.includes('_')?'摸切 ':'打 ')+tileName(p);
  }
  if (e.fulou || e.gang) {
    const {l,m}=e.fulou||e.gang;
    const tiles=meldTiles(m);
    return who(l)+' '+meldName(m)+' '+tileName((tiles.find(x=>x.claimed)||tiles[0]).tile);
  }
  if (e.kaigang) return '新宝牌指示牌 '+tileName(e.kaigang.baopai);
  if (e.pingju) return e.pingju.name==='荒牌平局'?'荒牌流局':e.pingju.name;
  const v=e.hule;
  return who(v.l)+(v.baojia==null?' 自摸':' 荣和 · '+who(v.baojia)+' 放铳')+' '+v.defen+' 点';
}
function finishText(log,dealer) {
  const q=log[0].qipai, ids=IDS.map((_,l)=>seatId(dealer,q.jushu,l));
  return log.filter(e=>e.hule||e.pingju).map(e=>describe(e,ids)).join(' / ');
}
function roundText(q) { return round(q)+' · '+q.changbang+' 本场'; }

function analysis(p,h,k) {
  const log=p.log[h], chosen=log[k]?.dapai;
  if (!chosen) return [];
  const b=frameAt(p,h,k-1), sp=b.shoupai[chosen.l];
  const seen=new Map();
  const count=t=>{ const n=normalize(t); seen.set(n,(seen.get(n)||0)+1); };
  for (const t of handTiles(sp)) count(t);
  for (const t of b.shan.baopai) count(t);
  for (let l=0;l<4;l++) {
    for (const t of b.he[l]._pai) if (!/[+=-]$/.test(t)) count(t);
    for (const m of b.shoupai[l]._fulou) for (const {tile} of meldTiles(m)) count(tile);
  }
  const options = new Map();
  for (const discard of M.Game.get_dapai(M.rule(),sp)) {
    const tile=discard.slice(0,2);
    if (options.has(tile)) continue;
    const next=sp.clone().dapai(discard);
    const waits=(M.Util.tingpai(next)||[]).map(t=>({tile:t,n:4-(seen.get(t)||0)})).filter(x=>x.n>0);
    const n=waits.reduce((a,x)=>a+x.n,0);
    const safeAgainst=[];
    for (let l=0;l<4;l++) if (l!==chosen.l && b.shoupai[l].lizhi && b.he[l].find(tile))
      safeAgainst.push(IDS[b.player_id[l]]);
    options.set(tile,{tile,n,waits,safeAgainst,chosen:tile===chosen.p.slice(0,2),x:M.Util.xiangting(next)});
  }
  return [...options.values()].sort((a,b)=>a.x-b.x||b.n-a.n||Number(b.chosen)-Number(a.chosen));
}
module.exports = {advance,frameAt,verifyReplay,handTiles,meldTiles,normalize,tileName,meldName,xiangtingText,describe,finishText,roundText,analysis};
