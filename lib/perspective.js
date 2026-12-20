'use strict';

const {seatId} = require('./config');

// Return exactly the observations available before an actual discard. The
// worker does not receive the selected tile, future actions or concealed hands.
function visibleAt(p,h,k,c) {
  const log=p.log[h],q=log[0].qipai,l=log[k].dapai.l,id=seatId(p.qijia,q.jushu,l);
  const messages=[{qipai:{...q,shoupai:q.shoupai.map((s,i)=>i===l?s:'')}}];
  for (let i=1;i<k;i++){
    const e=log[i];
    if (e.kaigang) continue;
    if (i+1<k && log[i+1].kaigang)messages.push(log[i+1]);
    const draw=e.zimo?'zimo':e.gangzimo?'gangzimo':null;
    if(draw)messages.push({[draw]:{l:e[draw].l,p:e[draw].l===l?e[draw].p:''}});
    else messages.push(e);
  }
  return {id,key:c.players[id],mode:c.mode,qijia:p.qijia,messages};
}

module.exports={visibleAt};
