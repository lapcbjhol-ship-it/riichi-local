'use strict';

const {config,int,gameSpec} = require('./config');
const {summarize,aggregate} = require('./stats');
const FORMAT = 'sifeng/1';
const BATCH = 'sifeng-batch/1';
function archive(options,index,paipu) {
  return {format:FORMAT,options:config(options),index,paipu};
}

// JSON imports are treated as inert data. Reconstruct only a typed list of
// known events. Never use a property from a file as a Board method name.
function unpack(data) {
  if (data?.format!==FORMAT) throw Error('请选择由四风牌室导出的单场 JSON 牌谱');
  const options = config(data.options);
  const index = int(data.index,0,options.games-1,'场次');
  const p = data.paipu;
  if (!p || !Array.isArray(p.log) || !p.log.length || p.log.length>256 ||
      ![p.defen,p.rank,p.point].every(a=>Array.isArray(a)&&a.length===4) ||
      !p.point.every(v=>typeof v==='string' && /^-?\d{1,5}\.\d$/.test(v)) ||
      !p.rank.every(v=>Number.isInteger(v)&&v>=1&&v<=4))
    throw Error('牌谱缺少有效结算');
  const seat = l=>int(l,0,3,'座位');
  const legalTile = t=>typeof t==='string' && /^(?:[mps]\d|z[1-7])$/.test(t);
  const isHand = t=>typeof t==='string' && t.length<=80 && /^[mpsz\d,+*=-]*$/.test(t);
  const numbers = a=>Array.isArray(a)&&a.length===4&&a.every(v=>Number.isInteger(v)&&Math.abs(v)<1000000);
  const labels = s=>typeof s==='string'&&s.length<40;
  function check(ok){if(!ok) throw Error('牌谱事件格式有误');}
  check(numbers(p.defen));
  for (const h of p.log) {
    check(Array.isArray(h) && h.length>=2 && h.length<=240);
    for (let i=0;i<h.length;i++) {
      const e = h[i], [key] = Object.keys(e);
      check(Object.keys(e).length===1);
      const v = e[key];
      check(v && typeof v==='object' && !Array.isArray(v));
      if (i===0) {
        check(key==='qipai' && legalTile(v.baopai) && numbers(v.defen) &&
          Array.isArray(v.shoupai)&&v.shoupai.length===4&&v.shoupai.every(isHand));
        seat(v.zhuangfeng); seat(v.jushu);
        int(v.changbang,0,256,'本场'); int(v.lizhibang,0,256,'供托');
        continue;
      }
      if (key==='kaigang') { check(legalTile(v.baopai)); continue; }
      if (key==='pingju') {
        check(i===h.length-1 && numbers(v.fenpei) && labels(v.name) &&
          Array.isArray(v.shoupai) && v.shoupai.length===4 && v.shoupai.every(isHand));
        continue;
      }
      seat(v.l);
      switch (key) {
        case 'zimo': case 'gangzimo': check(legalTile(v.p)); break;
        case 'dapai': check(typeof v.p==='string' && /^(?:[mps]\d|z[1-7])_?\*?$/.test(v.p)); break;
        case 'gang': case 'fulou': check(typeof v.m==='string' && /^[mpsz][\d+=-]{3,5}$/.test(v.m)); break;
        case 'hule':
          if (v.baojia!=null) seat(v.baojia);
          check(numbers(v.fenpei) && Number.isInteger(v.defen) && isHand(v.shoupai) &&
            Array.isArray(v.hupai) && v.hupai.length<=32 && v.hupai.every(t=>labels(t.name)) &&
            (v.fubaopai==null || (Array.isArray(v.fubaopai)&&v.fubaopai.length<=5&&v.fubaopai.every(legalTile))));
          break;
        default: throw Error('不支持的牌谱事件');
      }
    }
  }
  return {options,row:summarize(options,index,p),paipu:p};
}

function batchArchive(options,rows) {
  const filled=rows.filter(Boolean);
  return {format:BATCH,options:config(options),total:aggregate(filled),rows:filled};
}
function unpackBatch(file) {
  const c=config(file.options), rows=[];
  function check(ok){if (!ok) throw Error('批次数据不完整或格式不正确');}
  check(file.format===BATCH && Array.isArray(file.rows) && file.rows.length && file.rows.length<=c.games);
  for (const r of file.rows){
    const index=int(r.index,0,c.games-1,'场次');
    const {seed,dealer}=gameSpec(c,index);
    check(!rows[index] && seed===r.seed && dealer===r.dealer && Array.isArray(r.stats) && r.stats.length===4);
    const hands=int(r.hands,1,256,'局数'),draws=int(r.draws,0,hands,'流局');
    check(c.mode!=='hand'||hands===1);
    const stats=r.stats.map(s=>{
      const row={};
      for (const k of ['win','tsumo','dealIn','riichi','open','kan'])
        row[k]=int(s[k],0,hands*(k==='kan'?4:1),'局内计数');
      row.rank=int(s.rank,1,4,'顺位');
      row.score=int(s.score,-999999,999999,'终分');
      check(Number.isFinite(s.pt)&&Math.abs(s.pt)<=2000&&row.tsumo<=row.win);
      row.pt=s.pt;
      return row;
    });
    check(stats.map(s=>s.rank).sort().join('')==='1234' &&
      stats.reduce((s,e)=>s+e.score,0)===100000 &&
      Math.abs(stats.reduce((s,e)=>s+e.pt,0))<1e-6);
    rows[index]={index,seed,dealer,hands,draws,stats};
  }
  return {options:c,rows};
}
module.exports = {archive,unpack,batchArchive,unpackBatch,BATCH};
