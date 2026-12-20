'use strict';

const {config,IDS,BOTS,DEMO,MODES} = require('../lib/config');
const {totals,add,overview,resultsCsv,summaryCsv} = require('../lib/stats');
const {archive,unpack,batchArchive,unpackBatch,BATCH} = require('../lib/archive');
const {verifyReplay} = require('../lib/replay');
const {icon,badge} = require('./visual');
const createPlayer = require('./player');

const $=id=>document.getElementById(id);
for (const el of document.querySelectorAll('[data-icon]')) el.outerHTML=icon(el.dataset.icon);
const workerUrl=URL.createObjectURL(new Blob([$('worker-code').textContent],{type:'text/javascript'}));
const defaultJobs=Math.min(4,Math.max(1,(navigator.hardwareConcurrency||4)-1));
const cacheLimit=16, pageSize=12;
const ui={options:null,rows:[],total:totals(),cache:new Map(),selected:null,paipu:null,
  running:false,pool:new Set(),loader:null,started:0,clock:null,active:new Map(),page:0,version:0};
let toastTimer;
function toast(msg) {
  $('notice').hidden=false;$('notice').textContent=msg;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('notice').hidden=true,5200);
}
const player=createPlayer(showText,workerUrl);
function showText(title,contents) {
  player.pause();
  $('dialogTitle').textContent=title;
  if (typeof contents==='string') $('content').innerHTML=contents;
  else $('content').replaceChildren(contents);
  $('dialog').showModal();$('dialog').scrollTop=0;
}
$('help').onclick=()=>{
  const doc=$('manual').content.cloneNode(true);
  doc.getElementById('botHelp').innerHTML=Object.values(BOTS).map(b=>'<p><b>'+b.name+' · '+b.source+'</b>　'+b.text+'</p>').join('');
  showText('四风牌室 · 使用说明',doc);
};
$('close').onclick=()=>$('dialog').close();
$('dialog').onclick=e=>{if(e.target===$('dialog') && (e.clientX<$('dialog').getBoundingClientRect().left || e.clientX>$('dialog').getBoundingClientRect().right)) $('dialog').close();};
const bots=IDS.map((id,i)=>{
  const label=document.createElement('label');label.className='bot';label.innerHTML=badge(i);
  const select=document.createElement('select');select.id='bot'+i;select.setAttribute('aria-label',id+' 的策略');
  for (const [key,bot] of Object.entries(BOTS)){
    const o=new Option(bot.name,key);o.title=bot.text;select.add(o);
  }
  label.append(select);$('bots').append(label);
  return select;
});
function applyOptions(c) {
  $('setup').elements.mode.value=c.mode;
  $('seed').value=c.seed;$('games').value=c.games;
  $('paired').checked=c.paired;$('jobs').value=String(defaultJobs);
  bots.forEach((select,i)=>select.value=c.players[i]);hint();
}
function getOptions(){
  return config({mode:$('setup').elements.mode.value,seed:$('seed').valueAsNumber,games:$('games').valueAsNumber,
    players:bots.map(s=>s.value),paired:$('paired').checked});
}
function hint(){
  const n=$('games').valueAsNumber, paired=$('paired').checked;
  for (const b of document.querySelectorAll('[data-n]')) b.classList.toggle('selected',Number(b.dataset.n)===n);
  for (const select of bots) select.title=BOTS[select.value]?.text||'';
  const same=new Set(bots.map(b=>b.value)).size===1;
  $('hint').classList.toggle('warning',paired && (n%4!==0 || same));
  $('hint').textContent=paired?(same?'同策略会重复相同对局，建议取消勾选。':n%4!==0?'最后一组不足四场，建议选 4 的倍数。':'每组共用洗牌序列，四家各起庄一次。'):'每场用新牌山，按 A 到 D 轮换起庄。';
}
$('setup').oninput=hint;
$('same').onclick=()=>{bots.forEach(s=>s.value=bots[0].value);hint();};
$('reset').onclick=()=>applyOptions(DEMO);
$('dice').onclick=()=>{$('seed').value=crypto.getRandomValues(new Uint32Array(1))[0];};
for (const b of document.querySelectorAll('[data-n]')) b.onclick=()=>{$('games').value=b.dataset.n;hint();};

const fmt=n=>n.toLocaleString('en-US');
function renderStats() {
  const t=ui.total,c=ui.options;
  $('numbers').textContent=MODES[c.mode]+' · '+fmt(t.games)+' 场 · '+fmt(t.hands)+' 局 · 流局 '+fmt(t.draws)+' 局';
  $('batch').disabled=$('summary').disabled=$('csv').disabled=!t.games;
  $('history').hidden=!t.games;
  $('stats').innerHTML=overview(t).map(s=>{
    const bars=s.place.map(n=>'<i style="width:'+(n/t.games*100)+'%"></i>').join('');
    return '<tr><td>'+badge(s.id)+BOTS[c.players[s.id]].name+'</td><td><b>'+s.avgRank+'</b></td><td class="distribution"><div class="bars">'+bars+'</div><small>'+s.place.join(' / ')+'</small></td>'+
      '<td>'+s.firstRate+'</td><td>'+fmt(s.avgScore)+'</td><td>'+(Number(s.avgPt)>0?'+':'')+s.avgPt+'</td><td>'+s.winRate+
      '</td><td>'+s.dealInRate+'</td><td>'+s.riichiRate+'</td><td>'+s.openRate+'</td></tr>';
  }).join('') || '<tr><td colspan="10">完成第一场后显示成绩。</td></tr>';
  $('statsNote').textContent='按平均顺位从低到高排列。和牌、放铳、立直宣言、副露均按局计。'+(c.paired?'每四场共用牌山序列。':'')+(t.games<20?'样本较少，仅供复盘。':'');
  if ($('history').open) renderRows();
}
function renderRows() {
  const rows=ui.rows.filter(Boolean);
  const pages=Math.max(1,Math.ceil(rows.length/pageSize));
  ui.page=Math.min(Math.max(ui.page,0),pages-1);
  $('rows').innerHTML=rows.slice(ui.page*pageSize,(ui.page+1)*pageSize).map(r=>{
    const points=r.stats.map(s=>'<td class="'+(s.rank===1?'best':'')+'">'+fmt(s.score)+'</td>').join('');
    return '<tr><td>'+(r.index+1)+'</td><td>'+r.seed+'</td><td>'+IDS[r.dealer]+'</td><td>'+r.hands+'</td><td>'+r.draws+
      '</td>'+points+'<td><button class="text" data-match="'+r.index+'">查看</button></td></tr>';
  }).join('');
  $('page').textContent=(ui.page+1)+' / '+pages;$('back').disabled=!ui.page;$('forward').disabled=ui.page+1>=pages;
}
$('history').ontoggle=()=>{if ($('history').open) renderRows();};
$('back').onclick=()=>{ui.page--;renderRows();};$('forward').onclick=()=>{ui.page++;renderRows();};
$('rows').onclick=e=>{
  const btn=e.target.closest('[data-match]');
  if(!btn) return;
  select(Number(btn.dataset.match));
  document.querySelector('.replay').scrollIntoView({block:'start'});
};
function remember(i,p) {
  ui.cache.delete(i);ui.cache.set(i,p);
  while (ui.cache.size>cacheLimit) ui.cache.delete(ui.cache.keys().next().value);
}
function cancelLoader() {if(ui.loader)ui.loader.terminate();ui.loader=null;}
function select(i,initial=0){
  if (!ui.rows[i]) return;
  cancelLoader();
  ui.selected=i;ui.paipu=null;$('matches').value=String(i);
  function ready(p){remember(i,p);ui.paipu=p;player.load(ui.options,p,initial);}
  if (ui.cache.has(i)){ready(ui.cache.get(i));return;}
  player.clear('正在还原第 '+(i+1)+' 场','按种子 '+ui.rows[i].seed+' 重新演算');
  function failure(msg){cancelLoader();player.clear('还原失败',msg,false);toast(msg);}
  try {
    const w=ui.loader=new Worker(workerUrl);
    w.onmessage=({data})=>{
      if (w!==ui.loader) return;
      if (data.type==='error'){failure(data.message);return;}
      if (data.type==='result'){
        if (JSON.stringify(data.row)!==JSON.stringify(ui.rows[i])){failure('重算结果不一致，请重新开始。');return;}
        cancelLoader();ready(data.paipu);
      }
    };
    w.onerror=()=>{if(w===ui.loader) failure('浏览器未能启动本地计算线程');};
    w.postMessage({options:ui.options,index:i,keep:true});
  } catch(e) {failure(e.message);}
}
$('matches').onchange=()=>select(Number($('matches').value));
function reset(c,label) {
  ui.version++;cancelLoader();player.pause();
  Object.assign(ui,{options:c,rows:[],total:totals(),page:0,selected:null,paipu:null});
  ui.cache.clear();ui.active.clear();
  $('matches').replaceChildren();$('matches').disabled=true;
  $('source').textContent=label;
  $('progress').hidden=true;$('history').open=false;
  $('resume').hidden=true;
  renderStats();
}
function record(row,p,initial=0) {
  const i=row.index;
  ui.rows[i]=row;
  add(ui.total,row);
  const el=new Option('第 '+(i+1)+' 场 · 种子 '+row.seed,i);
  const nodes=$('matches').options;
  let pos=nodes.length;
  while (pos>0&&Number(nodes[pos-1].value)>i)pos--;
  $('matches').add(el,pos);$('matches').disabled=false;
  if (p) remember(i,p);
  if (ui.selected===null && p) select(i,initial);
  else if (ui.selected!==null) $('matches').value=String(ui.selected);
  renderStats();
}
function progress() {
  const done=ui.total.games, n=ui.options.games;
  const elapsed=(performance.now()-ui.started)/1000;
  $('count').textContent=done+' / '+n+' 场';
  $('meter').max=n;$('meter').value=done;
  const active=[...ui.active.values()];
  const stage=active.length===1?'第 '+(active[0].index+1)+' 场 第 '+active[0].hands+' 局':active.length+' 场并行';
  $('detail').textContent=(ui.running?stage+' · ':'')+ui.total.hands+' 局已结算 · '+elapsed.toFixed(1)+' 秒';
}
function controls(running){
  ui.running=running;
  $('options').disabled=$('reset').disabled=$('import').disabled=running;
  $('run').hidden=running;$('stop').hidden=!running;
}
function canContinue(){
  const missing=ui.options.games-ui.total.games;
  $('resume').hidden=!missing||!ui.total.games||ui.running;
  $('resume').textContent='继续上批 · 剩余 '+missing+' 场';
}
function finish(kind,msg){
  controls(false);clearInterval(ui.clock);
  for(const w of ui.pool)w.terminate();
  ui.pool.clear();ui.active.clear();progress();
  $('status').textContent=kind;
  $('source').textContent=ui.total.games?'自战结果':kind;
  canContinue();
  if (!ui.total.games) player.clear(kind,msg||'尚无已完成的场次，可重新开始。',false);
  if (msg) toast(msg);
}
function start(c,jobs,resume=false) {
  if (!resume) reset(c,'计算中');
  else {
    applyOptions(c);$('jobs').value=String(jobs);
    ui.version++;$('source').textContent='续跑中';$('resume').hidden=true;
  }
  controls(true);
  $('progress').hidden=false;$('status').textContent='正在自战';
  if (!resume) player.clear('四家 AI 正在对局','第一场结算后即可回看');
  ui.started=performance.now();progress();ui.clock=setInterval(progress,500);
  const version=ui.version;
  let next=0;
  function dispatch(w) {
    while (next<c.games && ui.rows[next]) next++;
    if(next>=c.games){ui.pool.delete(w);ui.active.delete(w);w.terminate();return;}
    const index=next++;
    ui.active.set(w,{index,hands:1});
    w.postMessage({options:c,index,keep:index<cacheLimit || index===c.games-1,progress:c.games<100});
  }
  function fail(msg){if (version===ui.version&&ui.running)finish('计算中止',msg);}
  try{
    for(let j=0;j<Math.min(jobs,c.games-ui.total.games);j++){
      const w=new Worker(workerUrl);ui.pool.add(w);
      w.onmessage=({data})=>{
        if(!ui.running || ui.version!==version || !ui.pool.has(w))return;
        try {
          if(data.type==='error') return fail(data.message);
          if(data.type==='progress'){ui.active.set(w,data);progress();return;}
          const {row,paipu}=data;
          record(row,paipu);
          if(ui.total.games===c.games) finish('自战完成');
          else {dispatch(w);progress();}
        }catch(e){fail(e.message);}
      };
      w.onerror=e=>fail(e.message||'未能启动本地计算，请使用 Edge 或 Chrome 打开文件。');
      dispatch(w);
    }
    progress();
  }catch(e){fail(e.message);}
}
$('setup').onsubmit=e=>{
  e.preventDefault();if(ui.running)return;
  try {start(getOptions(),Number($('jobs').value));}
  catch(e){toast(e.message);}
};
$('stop').onclick=()=>finish('已停止');
$('resume').onclick=()=>{if(!ui.running)start(ui.options,Number($('jobs').value),true);};
function download(name,data,type){
  const url=URL.createObjectURL(new Blob([data],{type}));
  const a=document.createElement('a');a.href=url;a.download=name;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
$('csv').onclick=()=>download('逐场明细-'+ui.options.seed+'.csv',resultsCsv(ui.options,ui.rows),'text/csv;charset=utf-8');
$('summary').onclick=()=>download('汇总统计-'+ui.options.seed+'.csv',summaryCsv(ui.options,ui.total),'text/csv;charset=utf-8');
$('batch').onclick=()=>download('自战批次-'+ui.options.seed+'.json',JSON.stringify(batchArchive(ui.options,ui.rows)),'application/json;charset=utf-8');
$('save').onclick=()=>{
  if (!ui.paipu) return;
  const name=MODES[ui.options.mode]+'-第'+(ui.selected+1)+'场-'+ui.rows[ui.selected].seed+'.json';
  download(name,JSON.stringify(archive(ui.options,ui.selected,ui.paipu)),'application/json;charset=utf-8');
};
function openArchive(data,label,initial=0){
  if (data?.format===BATCH) {
    const {options,rows}=unpackBatch(data);
    reset(options,'已导入批次');applyOptions(options);
    ui.rows=rows;
    const fragment=document.createDocumentFragment();
    for (const row of rows) if (row) {
      add(ui.total,row);
      fragment.append(new Option('第 '+(row.index+1)+' 场 · 种子 '+row.seed,row.index));
    }
    $('matches').append(fragment);$('matches').disabled=false;
    renderStats();canContinue();
    select(rows.findIndex(Boolean));
    return;
  }
  const {options,row,paipu}=unpack(data);
  verifyReplay(paipu);
  reset(options,label);applyOptions(options);record(row,paipu,initial);
}
$('import').onclick=()=>$('file').click();
$('file').onchange=async()=>{
  const file=$('file').files[0];$('file').value='';
  if(!file||ui.running)return;
  const version=ui.version;
  try{
    if(file.size>12*1024*1024)throw Error('请选择小于 12 MB 的牌谱或批次 JSON');
    const input=await file.text();
    if(ui.version===version&&!ui.running)openArchive(JSON.parse(input.replace(/^\ufeff/,'')),'已导入');
  }catch(e) {toast(e instanceof SyntaxError?'无法读取 JSON 牌谱':e.message);}
};
openArchive(JSON.parse($('example').textContent),'内置示例',74);
