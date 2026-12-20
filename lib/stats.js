'use strict';

const {IDS,BOTS,MODES,gameSpec,seatId} = require('./config');
const sum = a=>a.reduce((x,y)=>x+y,0);
const counters = ['win','tsumo','dealIn','riichi','open','kan'];
function zeroes() { return Object.fromEntries(counters.map(k=>[k,0])); }

function summarize(c,index,p) {
  const {seed,dealer} = gameSpec(c,index);
  if (p.qijia !== dealer || !p.log.length || p.rank.slice().sort().join('') !== '1234' ||
      p.defen.length !== 4 || !p.defen.every(Number.isInteger) || sum(p.defen) !== 100000 ||
      p.point.length !== 4 || !p.point.every(x=>Number.isFinite(+x)) || Math.abs(sum(p.point.map(Number)))>1e-5)
    throw Error('结算未通过分数或顺位校验');
  const stats = IDS.map((_,i)=>({...zeroes(), rank:p.rank[i], score:p.defen[i], pt:+p.point[i]}));
  let draws = 0;
  for (const log of p.log) {
    const q = log[0]?.qipai;
    if (!q || (!log.at(-1).pingju && !log.at(-1).hule)) throw Error('缺少起手或结算');
    const id = l=>seatId(dealer,q.jushu,l);
    const losers = new Set(), callers = new Set(), ready = new Set();
    for (const {hule,pingju,dapai,fulou,gang} of log) {
      if (hule) {
        stats[id(hule.l)].win++;
        if (hule.baojia == null) stats[id(hule.l)].tsumo++;
        else losers.add(id(hule.baojia));
      }
      if (pingju) draws++;
      if (dapai?.p.endsWith('*')) ready.add(id(dapai.l));
      if (fulou) {
        callers.add(id(fulou.l));
        if ((fulou.m.match(/\d/g)||[]).length===4) stats[id(fulou.l)].kan++;
      }
      if (gang) stats[id(gang.l)].kan++;
    }
    for (const k of losers) stats[k].dealIn++;
    for (const k of callers) stats[k].open++;
    for (const k of ready) stats[k].riichi++;
  }
  return {index,seed,dealer,hands:p.log.length,draws,stats};
}

function totals() {
  return {games:0, hands:0, draws:0, stats:IDS.map((_,id)=>({
    ...zeroes(),id,score:0,rank:0,pt:0,place:[0,0,0,0]
  }))};
}
function add(total,row) {
  total.games++;
  total.hands+=row.hands;
  total.draws+=row.draws;
  row.stats.forEach((r,i)=>{
    const target = total.stats[i];
    for (const key of [...counters,'rank','score']) target[key]+=r[key];
    target.pt = Math.round((target.pt+r.pt)*10)/10;
    target.place[r.rank-1]++;
  });
  return total;
}
function aggregate(rows) { return rows.reduce(add,totals()); }
function pct(n,d) { return d ? (100*n/d).toFixed(1)+'%' : '—'; }
function overview(t) {
  if (!t.games) return [];
  return t.stats.map(s=>({...s, avgScore:Math.round(s.score/t.games),
    avgRank:(s.rank/t.games).toFixed(3), avgPt:(s.pt/t.games).toFixed(2),
    firstRate:pct(s.place[0],t.games), lastRate:pct(s.place[3],t.games),
    winRate:pct(s.win,t.hands), dealInRate:pct(s.dealIn,t.hands),
    riichiRate:pct(s.riichi,t.hands), openRate:pct(s.open,t.hands)
  })).sort((a,b)=>a.rank-b.rank || b.pt-a.pt || a.id-b.id);
}
function csv(rows) {
  return '\ufeff'+rows.map(line=>line.map(v=>String(v).replace(/"/g,'""')).map(v=>/[",\n\r]/.test(v)?'"'+v+'"':v).join(',')).join('\r\n')+'\r\n';
}
function resultsCsv(c,rows) {
  const table = [['场次','赛制','种子','起庄','同牌轮换','局数','流局','编号','策略','代码','顺位','终分','顺位分PT','和牌局','自摸局','放铳局','立直宣言局','副露局','杠数']];
  for (const r of rows) if (r) r.stats.forEach((s,i)=>{
    const key = c.players[i];
    table.push([r.index+1,MODES[c.mode],r.seed,IDS[r.dealer],c.paired?'是':'否',r.hands,r.draws,
      IDS[i],BOTS[key].name,key,s.rank,s.score,s.pt,...counters.map(k=>s[k])]);
  });
  return csv(table);
}
function summaryCsv(c,total) {
  const table = [['赛制','起始种子','同牌轮换','场数','局数','流局','编号','策略','代码','平均顺位','平均终分','平均PT','一位','二位','三位','四位','一位率','四位率','和牌率','放铳率','立直宣言率','副露率','和牌局','自摸局','放铳局','立直宣言局','副露局','杠数']];
  for (const s of overview(total)) {
    const key = c.players[s.id];
    table.push([MODES[c.mode],c.seed,c.paired?'是':'否',total.games,total.hands,total.draws,
      IDS[s.id],BOTS[key].name,key,s.avgRank,s.avgScore,s.avgPt,...s.place,s.firstRate,s.lastRate,
      s.winRate,s.dealInRate,s.riichiRate,s.openRate,...counters.map(k=>s[k])]);
  }
  return csv(table);
}
module.exports = {summarize,totals,add,aggregate,overview,pct,resultsCsv,summaryCsv};
