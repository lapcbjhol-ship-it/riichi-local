'use strict';

// Only take the sanitised per-move audit. Never embed an event stream,
// user profile, recorded time, local path or account in a shareable report.
const {auditCsv}=require('../lib/practice-report');
const {style,logic}=require('./theme');
const fs=require('node:fs');
const path=require('node:path');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>Number.isFinite(n)?n.toLocaleString('en-US'):'—';
const signed=n=>!Number.isFinite(n)?'—':(n>0?'+':'')+num(n);
const label=h=>h.round+(h.honba?' · '+h.honba+' 本场':'');
function chart(rows) {
  const series=[rows[0].before,...rows.map(h=>h.after)];
  if(!series.every(Number.isFinite))return '<p>部分结算缺少点数，无法绘制完整走势。</p>';
  const low=Math.floor((Math.min(...series)-1300)/5000)*5000;
  const high=Math.ceil((Math.max(...series)+1300)/5000)*5000;
  const bottom=150,top=12, width=Math.max(910,series.length*69+64);
  const y=n=>Math.round(bottom-(n-low)*(bottom-top)/(high-low));
  const x=i=>Math.round(72+i*(width-116)/(series.length-1));
  const step=Math.max(5000,Math.ceil((high-low)/20000)*5000);
  let ticks='';
  for(let n=low;n<=high;n+=step) {
    ticks+='<line x1="60" y1="'+y(n)+'" x2="'+(width-22)+'" y2="'+y(n)+'" stroke="#dce4dd" stroke-dasharray="4 4"/>'+
      '<text x="48" y="'+(y(n)+4)+'" text-anchor="end">'+num(n)+'</text>';
  }
  const points=series.map((n,i)=>x(i)+','+y(n)).join(' ');
  const dots=series.map((n,i)=>{
    const tag=i?label(rows[i-1]):'起点';
    const mark=i?rows[i-1].round+(rows[i-1].honba?'·'+rows[i-1].honba:''):'起点';
    return '<g><title>'+esc(tag)+'　'+num(n)+'</title><circle cx="'+x(i)+'" cy="'+y(n)+'" r="4" fill="#147960" stroke="#fff" stroke-width="2"/>'+
      '<text x="'+x(i)+'" y="'+Math.max(13,y(n)-10)+'" text-anchor="middle" class="point">'+num(n)+'</text>'+
      '<text x="'+x(i)+'" y="171" text-anchor="middle">'+esc(mark)+'</text></g>';
  }).join('');
  return '<div class="scroll"><svg role="img" aria-label="各局结算后本家点数" style="min-width:'+Math.ceil(width*.81)+'px" viewBox="0 0 '+width+' 188">'+
    '<defs><linearGradient id="shade" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#3b9c78" stop-opacity=".20"/><stop offset="1" stop-color="#3b9c78" stop-opacity=".01"/></linearGradient></defs>'+
    ticks+'<polygon fill="url(#shade)" points="'+x(0)+','+bottom+' '+points+' '+x(series.length-1)+','+bottom+'"/>'+
    '<polyline points="'+points+'" stroke="#147960" stroke-width="2.5" fill="none" stroke-linejoin="round"/>'+dots+'</svg></div>';
}
function move(m,i) {
  const role=m.match===true?'ok':m.match===false?'bad':'unknown';
  const flag=m.match===true?'一致':m.match===false?'不同':'未确认';
  const tenpai=m.shanten===0?'听牌':m.shanten>0?m.shanten+' 向听':'—';
  const count=m.outs?.reduce((s,t)=>s+t.n,0);
  const outs=m.outs?.length?'<details><summary>'+count+' 张</summary><small>'+
    m.outs.map(t=>esc(t.name)+' × '+t.n).join('、')+'</small></details>':count===0?'0 张':'—';
  const high=['吃','碰','明杠','加杠','暗杠','自摸','荣和','立直','九种九牌'].includes(m.action);
  return '<tr class="'+role+(high?' key':'')+'"><td>'+String(i+1).padStart(2,'0')+'</td><td>'+esc(m.trigger)+
    '</td><td class="choice">'+esc(m.advice)+(m.branch?' <small>（'+esc(m.branch)+'）</small>':'')+'</td><td>'+esc(m.actual)+'</td><td><span>'+flag+'</span></td><td>'+
    tenpai+'</td><td>'+outs+'</td><td>'+esc(m.risk??'—')+'</td></tr>';
}
function hand(h,i) {
  const delta=h.after==null?NaN:h.after-h.before;
  return '<article id="hand'+i+'"><header><div><h2>'+esc(label(h))+'<small>自风 · '+esc(h.wind)+'</small></h2><p>'+
    esc(h.method||h.result)+(h.rank?'　局后第 '+h.rank+' 位':'')+'　'+h.moves.length+' 次决策　'+h.matches+' 次一致</p></div><div class="score">'+num(h.before)+' → '+num(h.after)+
    '<b class="'+(delta>=0?'g':'r')+'">'+signed(delta)+'</b></div></header><div class="scroll"><table><thead><tr>'+
    ['步','触发','策略建议','记录动作','核对','舍牌后','未见有效牌','危险度'].map(t=>'<th>'+t+'</th>').join('')+
    '</tr></thead><tbody>'+h.moves.map(move).join('')+'</tbody></table></div><p class="empty" hidden>本局没有符合筛选条件的动作。</p></article>';
}
function render(rows,ranked=false,east=false) {
  if(!rows.length)throw Error('无完整牌局');
  const moves=rows.flatMap(h=>h.moves),total=moves.length,matched=moves.filter(m=>m.match===true).length;
  const unknown=moves.filter(m=>m.match==null).length,won=rows.filter(h=>h.result==='本家和牌').length;
  const end=rows.at(-1).after,diff=end==null?NaN:end-rows[0].before;
  const rank=rows.at(-1).rank;
  const lost=rows.filter(r=>r.method==='本家放铳').length;
  const classic=moves.filter(m=>m.branch==='原版').length,net=moves.filter(m=>m.branch==='582500').length;
  const mixSummary=classic+net?'<p>建议来源按步骤统计，原版 '+classic+' 步，582500 '+net+' 步。吃碰和随后的舍牌沿用同一策略。</p>':'';
  const tiles=[['结算点数',num(end),signed(diff)+' 点'+(rank?' · 第 '+rank+' 位':'')],['本家和牌',won+' 局','共 '+rows.length+' 局 · 放铳 '+lost+' 次'],
    ['动作一致',matched+' / '+total,'逐步复算与牌谱对照'],['未确认',unknown+' 步',(total-matched-unknown)+' 步不同']];
  const stats=tiles.map(([title,value,caption])=>'<div><span>'+title+'</span><strong>'+value+'</strong><small>'+caption+'</small></div>').join('');
  const tabs=rows.map((h,i)=>'<button aria-controls="hand'+i+'" aria-pressed="'+(i===0)+'">'+esc(label(h))+'</button>').join('');
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\';style-src \'unsafe-inline\';script-src \'unsafe-inline\';base-uri \'none\';form-action \'none\'">'+
    '<title>'+(east?'银之间四人东':'四麻半庄')+' · 本地复盘</title><style>'+style+'</style><body><main>'+
    '<div class="brand"><i aria-hidden="true">四</i>四风牌室<span>'+(east?'银之间四人东':ranked?'段位四人南':'人机练习')+'　／　'+esc(rows[0].strategy||'综合攻守')+'</span></div>'+
    '<h1>'+(east?'四人东风战':'四麻半庄')+'复盘</h1><p>从本家视角按出牌顺序复算，每一步只使用当时可见的信息。</p>'+mixSummary+
    '<section class="stats">'+stats+'</section><section class="panel"><h2>本家点数<small class="hint">左右滑动查看完整走势</small></h2>'+chart(rows)+'</section>'+
    '<div class="strip"><h2>逐步核对</h2><label>筛选 <select id="filter"><option value="all">全部动作</option><option value="key">鸣牌、立直与和牌</option><option value="check">不同与未确认</option></select></label></div>'+
    '<nav aria-label="选择牌局">'+tabs+'</nav>'+rows.map(hand).join('')+
    '<footer><h3>怎么看这张表</h3><p>点开未见有效牌的数字，可以查看牌种和枚数。未见牌可能在其他人手里或王牌中。危险度用于比较立直后的舍牌风险，空白表示该步没有评估。</p>'+
    '<p>星号表示从他家取得的牌。若他家抢先和牌或碰杠，记录可能无法确认本家的选择。动作一致只说明策略与实际记录相符，不能证明选择最优。分数取自局末记录，最终结算以客户端为准。</p></footer>'+
    '</main><script>'+logic+'</script></body></html>';
}
function save(rows,dir,stem,ranked=false,east=false) {
  const file=stem+'.csv',html=stem+'.html';
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,file),auditCsv(rows),{flag:'wx'});
  fs.writeFileSync(path.join(dir,html),render(rows,ranked,east),{flag:'wx'});
  return {file,html};
}
module.exports={render,save};
