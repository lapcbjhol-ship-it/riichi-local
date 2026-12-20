'use strict';
const M = require('@kobalab/majiang-core');
const {IDS,WINDS,BOTS} = require('../lib/config');
const {frameAt,describe,finishText,handTiles,meldTiles,meldName,tileName,xiangtingText,roundText,analysis} = require('../lib/replay');
const {icon,tile,esc,badge} = require('./visual');
const {visibleAt}=require('../lib/perspective');

const $ = id=>document.getElementById(id);
const fmt = n=>n.toLocaleString('en-US');
const signed = n=>n?((n>0?'+':'')+fmt(n)):'±0';
function yaku(hule) {
  const names = {'門前清自摸和':'门前清自摸和','ドラ':'宝牌','赤ドラ':'赤宝牌','裏ドラ':'里宝牌','ダブル立直':'双立直','断幺九':'断幺九','海底摸月':'海底摸月','嶺上開花':'岭上开花','七対子':'七对子','対々和':'对对和','一盃口':'一杯口','三色同順':'三色同顺','一気通貫':'一气通贯','混一色':'混一色'};
  const parts=hule.hupai.map(y=>esc(names[y.name]||y.name)+(Number(y.fanshu)>1?' ×'+Number(y.fanshu):''));
  const value=hule.damanguan?Number(hule.damanguan)+' 倍役满':Number(hule.fanshu)+' 番 '+Number(hule.fu)+' 符';
  return value+' · '+parts.join('、');
}

function createPlayer(showDialog,workerUrl){
  let p, options, h=0, k=0, timer=null, recent=-1;
  const seats=IDS.map(()=>{
    const row=document.createElement('div');
    row.className='seat';
    $('table').append(row);
    return row;
  });
  let cache=[];
  const log=()=>p.log[h];
  const end=()=>log().length-1;
  const finished=()=>h===p.log.length-1 && k===end();

  function displaySeats(b,e) {
    const q=log()[0].qipai;
    const winners=log().slice(0,k+1).filter(t=>t.hule).map(t=>t.hule.l);
    for (let l=0;l<4;l++){
      const id=b.player_id[l], active=e.hule?l===e.hule.l:b.lunban===l && !e.pingju;
      const sp=b.shoupai[l], tiles=handTiles(sp), pool=b.he[l]._pai;
      const drawn=sp._zimo && sp._zimo.length===2;
      const hand=tiles.map((t,i)=>tile(t,drawn&&i===tiles.length-1?'drawn'+(active?' hot':''):'')).join('');
      const calls=sp._fulou.map(m=>'<div class="meld" title="'+meldName(m)+'">'+meldTiles(m).map(x=>tile(x.tile,x.claimed?'claimed':'')).join('')+'</div>').join('');
      const river=pool.map((t,i)=>tile(t,(t.includes('*')?'declared ':'')+(/[+=-]$/.test(t)?'taken ':'')+
        (e.dapai?.l===l && i===pool.length-1?'hot':''))).join('');
      const diff=k===end()?b.defen[id]-q.defen[l]:0;
      const label=winners.includes(l)?'和牌':xiangtingText(M.Util.xiangting(sp));
      const after=(finished()?'<strong>第 '+p.rank[id]+' 位</strong>':sp.lizhi?'<strong>立直</strong>':'');
      const html='<div class="person"><div class="name">'+badge(id)+BOTS[options.players[id]].name+
        '<span class="wind '+(l===0?'dealer':'')+'">'+WINDS[l]+'</span></div><div class="score">'+fmt(b.defen[id])+
        (diff?' <span>'+signed(diff)+'</span>':'')+'</div></div>'+
        '<div class="tiles"><div class="hand">'+hand+calls+'</div><div class="pool">'+(river||'<span class="empty">尚未舍牌</span>')+'</div></div>'+
        '<div class="ranklabel">'+label+after+'</div>';
      seats[id].classList.toggle('active',active);
      if (cache[id]!==html) {seats[id].innerHTML=html; cache[id]=html;}
    }
  }
  function render(){
    const b=frameAt(p,h,k), e=log()[k], q=log()[0].qipai;
    $('rounds').value=h;
    $('left').innerHTML='余 <b>'+b.shan.paishu+'</b> 张';
    $('sticks').innerHTML='供托 <b>'+b.lizhibang+'</b>';
    $('dora').innerHTML='<span>宝牌指示</span>'+b.shan.baopai.map(t=>tile(t)).join('');
    displaySeats(b,e);
    $('action').textContent=describe(e,b.player_id);
    $('frame').textContent='第 '+k+' / '+end()+' 步';
    recent=k;
    while(recent>=0&&!log()[recent].dapai)recent--;
    $('inspect').disabled=recent<0;
    $('inspect').title=recent<0?'请先走到舍牌步骤':'查看第 '+recent+' 步的牌效';
    $('inspect').lastChild.textContent=recent===k?'牌效分析':'上次舍牌分析';
    $('seek').max=end(); $('seek').value=k;
    const percent=100*k/end();
    $('seek').style.background='linear-gradient(to right,#1f8062 '+percent+'%,#dfe9e3 '+percent+'%)';
    $('prev').disabled=h===0&&k===0;
    $('next').disabled=finished();
    $('nextHand').disabled=h===p.log.length-1;
    $('prevHand').disabled=h===0;
    $('end').disabled=k===end();
    $('result').hidden=k!==end();
    if (k===end()) {
      const parts=['<div><b>'+esc(roundText(q))+'</b>　'+esc(finishText(log(),p.qijia))+'</div>'];
      for (const t of log()) if (t.hule) {
        const v=t.hule;
        const extra=v.fubaopai?.length?'　里宝指示 '+v.fubaopai.map(tileName).join('、'):'';
        parts.push('<div>'+IDS[b.player_id[v.l]]+'　'+yaku(v)+extra+'</div>');
      }
      if (finished()) {
        const sorted=[0,1,2,3].sort((a,b)=>p.rank[a]-p.rank[b]);
        parts.push('<div><b>终局</b>　'+sorted.map(i=>IDS[i]+' '+fmt(p.defen[i])).join('　')+'</div>');
      }
      $('result').innerHTML=parts.join('');
    }
    if (finished()) pause();
  }
  function pause(){
    clearInterval(timer);timer=null;
    $('play').innerHTML=icon('play'); $('play').setAttribute('aria-label','播放'); $('play').title='播放（空格）';
  }
  function step(delta){
    if (!p) return;
    if (k+delta>end()) {if (h===p.log.length-1){pause();return;}h++;k=0;}
    else if (k+delta<0) {if (h===0) return;h--;k=end();}
    else k+=delta;
    render();
  }
  function play(){
    if (!p) return;
    if (timer!==null){pause();return;}
    if (finished()){h=0;k=0;render();}
    $('play').innerHTML=icon('pause'); $('play').setAttribute('aria-label','暂停'); $('play').title='暂停（空格）';
    timer=setInterval(()=>step(1),700/Number($('rate').value));
  }
  function chooseHand(hand){pause();h=hand;k=0;render();}
  function load(c,paipu,initial=0){
    pause();p=paipu;options=c;h=0;
    k=Math.min(initial,end());
    $('rounds').replaceChildren(...p.log.map((log,i)=>new Option(roundText(log[0].qipai),String(i))));
    $('stage').hidden=false;$('blank').hidden=true;
    $('save').disabled=false;
    render();
  }
  function clear(message,hint,busy=true){
    pause();p=null;cache=[];
    $('blank').hidden=false;$('stage').hidden=true;$('save').disabled=true;
    $('waitText').textContent=message;$('waitHint').textContent=hint;
    document.querySelector('.waiting').hidden=!busy;
  }
  $('play').onclick=play;
  $('prev').onclick=()=>{pause();step(-1);};
  $('next').onclick=()=>{pause();step(1);};
  $('prevHand').onclick=()=>chooseHand(h-1);
  $('nextHand').onclick=()=>chooseHand(h+1);
  $('end').onclick=()=>{pause();k=end();render();};
  $('seek').oninput=()=>{pause();k=Number($('seek').value);render();};
  $('rounds').onchange=()=>chooseHand(Number($('rounds').value));
  $('rate').onchange=()=>{if (timer!==null){pause();play();}};
  $('inspect').onclick=()=>{
    pause();
    const a=analysis(p,h,recent);
    const title=describe(log()[recent],frameAt(p,h,recent).player_id);
    const view=visibleAt(p,h,recent,options),bot=BOTS[view.key];
    const chosen=log()[recent].dapai.p;
    const picked=a.find(r=>r.chosen);
    const summary=picked?'打出'+tileName(picked.tile)+'后为'+xiangtingText(picked.x)+'，还有 '+picked.waits.length+' 种、'+picked.n+' 张未见有效牌。':'';
    showDialog('第 '+recent+' 步 · '+title,'<p><b>'+bot.name+'</b>　'+bot.text+'</p>'+
      '<div class="explain"><b id="rechecked">正在复算策略…</b>　'+summary+'</div>'+
      '<div class="scroller" id="analysisBody"></div>'+
      '<div class="subtle">按向听数、有效张数排序。现物只标记立直者自己打过的牌。策略估值和危险度是各算法内部的分数，仅适合同一步内比较，不能当作真实得点或放铳概率。横线表示没有该项评估。</div>');
    function table(detail) {
      const hasRisk=detail.some(x=>x.risk!=null),hasEv=view.key==='full';
      const score=n=>n==null?'—':n.toFixed(2);
      const rows=a.map(r=>{
        const d=detail.find(x=>x.tile===r.tile);
        return '<tr class="'+(r.chosen?'picked':'')+'"><td>'+tile(r.tile)+(r.chosen?'<b>实打</b>':'')+'</td><td>'+
          xiangtingText(r.x)+'</td><td>'+r.n+' 张</td>'+(hasEv?'<td>'+score(d?.ev)+'</td>':'')+
          (hasRisk?'<td>'+score(d?.risk)+'</td>':'')+'<td><div class="waittiles">'+
          (r.waits.map(x=>'<span>'+tile(x.tile)+'×'+x.n+'</span>').join('')||'—')+
          '</div></td><td>'+(r.safeAgainst.join('、')||'—')+'</td></tr>';
      }).join('');
      $('analysisBody').innerHTML='<table class="analysis"><thead><tr><th>打出</th><th>牌形</th><th>进张</th>'+
        (hasEv?'<th>策略估值</th>':'')+(hasRisk?'<th>危险度</th>':'')+
        '<th>有效牌与未见张数</th><th>现物对谁</th></tr></thead><tbody>'+rows+'</tbody></table>';
    }
    table([]);
    let worker;
    const cancel=()=>{worker?.terminate();$('dialog').removeEventListener('close',cancel);};
    const failed=()=>{cancel();if($('rechecked'))$('rechecked').textContent='未能复算，仅列牌效';};
    try{
      worker=new Worker(workerUrl);
      $('dialog').addEventListener('close',cancel);
      worker.onmessage=({data})=>{
        cancel();
        if (!$('rechecked')) return;
        if(!data.selected)return failed();
        $('rechecked').textContent=data.selected===chosen?'策略复算一致':'复算与牌谱不同';
        table(data.detail);
      };
      worker.onerror=failed;
      worker.postMessage({type:'explain',view});
    }catch{failed();}
  };
  document.addEventListener('keydown',e=>{
    if (!p || $('dialog').open || e.ctrlKey || e.altKey || e.metaKey ||
      /^(INPUT|SELECT|BUTTON|SUMMARY)$/.test(e.target.tagName)) return;
    if (e.code==='Space') {e.preventDefault();play();}
    else if (e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();pause();step(e.key==='ArrowLeft'?-1:1);}
  });
  return {load,clear,pause};
}
module.exports = createPlayer;
