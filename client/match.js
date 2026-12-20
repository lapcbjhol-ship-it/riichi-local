'use strict';

// The log contains ActionHule after *each* win, including dealer repeats.
// In standard 25k/30k friendly hanchan rooms there is no explicit "last
// hand" bit on most wins. For ambiguous draws and dealer win-stop, wait
// for the next deal before deciding whether this is really the last hand.
function boundary(format,start,end) {
  if(!end || end.kind!=='end')return 'open';
  if(end.final===true)return 'final';
  if(format==='hand')return end.result==='win'?'final':'open';
  if(!['hanchan','east','sanma'].includes(format)||!start)return 'open';
  const lastSeat=format==='sanma'?2:3;
  const target=format==='sanma'?40000:30000;
  const lastWind=format==='east'?0:1;
  const scores=end.scores;
  if(scores?.some(n=>n<0))return 'final';
  if(start.wind<lastWind || (start.wind===lastWind && start.dealer!==lastSeat))return 'open';
  if(end.result==='abort')return 'open';
  if(!scores)return 'possible';
  const max=Math.max(...scores);
  const dealer=start.dealer;
  if(start.wind>lastWind) return (max>=target || dealer===lastSeat)?'possible':'open';
  if(max<target)return 'open';
  if(end.result==='draw') {
    if (end.tenpai?.[dealer] && scores.indexOf(max)!==dealer) return 'open';
    return 'possible';
  }
  if(!end.winners.includes(dealer))return 'final';
  return scores.indexOf(max)===dealer?'possible':'open';
}
function roundLabel(start) {
  if(!start)return '';
  return '东南西北'[start.wind]+['一','二','三','四'][start.dealer]+'局'+
    (start.honba?' '+start.honba+' 本场':'');
}
module.exports={boundary,roundLabel};
