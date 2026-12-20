'use strict';
const M=require('@kobalab/majiang-core');
const Player=require('@kobalab/majiang-ai');
const normal=h=>Math.min(M.Util.xiangting_yiban(h),M.Util.xiangting_qidui(h));
const face=p=>p[0]+(+p[1]||5);
const terminals='m1 m9 p1 p9 s1 s9 z1 z2 z3 z4 z5 z6 z7'.split(' ');

// Count only information the player has seen. A missing orphan with four
// visible copies rules out kokushi. A structurally complete tenpai still
// counts at an exhaustive draw, so leave those positions to the engine.
function blocked(h,left) {
  if(h._fulou.length || h.lizhi)return false;
  const k=M.Util.xiangting_guoshi(h);
  return k>0 && k<normal(h) &&
    terminals.some(t=>h._bingpai[t[0]][+t[1]]===0 && left[t[0]][+t[1]]===0);
}
function shape(h,left) {
  return blocked(h,left)?normal(h):M.Util.xiangting(h);
}
function fallback(player,primary) {
  const h=player.shoupai,sp=player._suanpai;
  if (!primary || primary.endsWith('*') || h.lizhi || h._fulou.length ||
      !blocked(h,sp._paishu)) return primary;
  const options=player.get_dapai(h),rivers=player.model.he;
  const threat=sp.suan_weixian_all(h._bingpai);
  // Preserve an existing safe discard against a declared riichi, including
  // the base player's ordering of multiple safe options for future turns.
  if (threat && threat(primary)===0) return primary;
  const pressure=[];
  for (let i=0;i<4;i++) {
    if (i===player._menfeng)continue;
    const calls=player.model.shoupai[i]._fulou.length,n=rivers[i]._pai.length;
    if(calls>=2 || calls && n>=10 || n>=13)
      pressure.push({i,weight:(i===0?1.5:1)*(1+calls)});
  }
  const fold=!!threat || pressure.length>0 && (normal(h)>=4 || player.shan.paishu<=24);
  const rows=options.map(p=>{
    const after=h.clone().dapai(p);
    const distance=normal(after);
    const outs=M.Util.tingpai(after,normal).reduce((s,t)=>s+sp._paishu[t[0]][+t[1]],0);
    const tile=face(p);
    const danger=pressure.reduce((v,{i,weight})=>v+weight*
      sp.suan_weixian(tile,i,h._bingpai[tile[0]][+tile[1]]),0);
    return {p,distance,outs,danger,riichi:threat?threat(p):0,
      cost:sp.paijia(p),same:p===primary?0:1};
  });
  rows.sort((a,b)=>a.riichi-b.riichi || (fold?a.danger-b.danger:0) ||
    a.distance-b.distance || b.outs-a.outs || a.danger-b.danger ||
    a.cost-b.cost || a.same-b.same);
  return rows[0]?.p||primary;
}
class Ranked extends Player {
  select_dapai(info) {
    return fallback(this,super.select_dapai(info));
  }
}
module.exports={Ranked,blocked,shape,fallback};
