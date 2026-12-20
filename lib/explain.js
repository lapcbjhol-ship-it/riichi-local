'use strict';

const {classes,rules}=require('./engine');
const {IDS}=require('./config');

function explain({id,key,mode,qijia,messages}) {
  const bot=new classes[key]();
  bot.action({kaiju:{id,qijia,rule:rules(mode),title:'复算',player:IDS}});
  const info=[], choose=bot.select_dapai;
  bot.select_dapai=function(){return choose.call(this,info);};
  for (const msg of messages.slice(0,-1))bot.action(msg);
  let answer;
  bot.action(messages.at(-1),reply=>{answer=reply;});
  if (!answer?.dapai) return {selected:null,detail:[]};
  const detail=[];
  const opponents=bot.model.shoupai.flatMap((sp,l)=>l!==bot._menfeng&&sp.lizhi?[l]:[]);
  const danger=key==='full'?bot._suanpai.suan_weixian_all(bot.shoupai._bingpai):null;
  for(const p of bot.get_dapai(bot.shoupai)){
    const tile=p.slice(0,2);
    if(detail.some(d=>d.tile===tile))continue;
    const ev=info.find(i=>i.p===tile && !i.m)?.ev;
    let risk;
    if(danger)risk=danger(p);
    else if(opponents.length && ['safe','call'].includes(key))
      risk=Math.max(...opponents.map(l=>bot._suanpai.suan_weixian(p,l)));
    detail.push({tile,ev:Number.isFinite(ev)?ev:null,risk:Number.isFinite(risk)?risk:null});
  }
  return {selected:answer.dapai,detail};
}

module.exports={explain};
