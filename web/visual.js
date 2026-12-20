'use strict';

const {IDS} = require('../lib/config');
const {tileName} = require('../lib/replay');
const paths = {
  help:'<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4.6 2.5Q12 12.5 12 14m0 3h.01"/>',
  play:'<path d="M6 4.5Q6 3 7.5 3.8l12 7.4q1.5.8 0 1.6l-12 7.4Q6 21 6 19.5z" fill="currentColor" stroke="none"/>',
  pause:'<path d="M8.5 5v14m7-14v14" stroke-width="4"/>',
  stop:'<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/>',
  chart:'<path d="M4 4v16h16M9 15v-4m5 4V6m5 9V9"/>',
  download:'<path d="M4 15v4q0 1 1 1h14q1 0 1-1v-4M12 3v12m-5-5 5 5 5-5"/>',
  upload:'<path d="M4 15v4q0 1 1 1h14q1 0 1-1v-4M12 3v12M7 8l5-5 5 5"/>',
  close:'<path d="M5 5l14 14M19 5 5 19"/>',
  reset:'<path d="M4 4v6h6M4 10a8 8 0 1 1 1 6"/>',
  dice:'<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M7.8 7.8h.1m4.1 4.2h.1m4.1 4.2h.1" stroke-width="3"/>',
  left:'<path d="M15 5l-7 7 7 7"/>',
  right:'<path d="M9 5l7 7-7 7"/>',
  leftEnd:'<path d="M6 5v14m12-13-9 6 9 6z" fill="currentColor"/>',
  rightEnd:'<path d="M18 5v14M6 6l9 6-9 6z" fill="currentColor"/>'
};
const icon = name=>'<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="none">'+paths[name]+'</svg>';
const esc = s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const badge = i=>'<span class="id id'+i+'">'+IDS[i]+'</span>';
const red='#c43332', green='#067052', blue='#16375c';
const dots = [
  [], [[1,1]], [[1,0],[1,2]], [[0,0],[1,1],[2,2]], [[0,0],[2,0],[0,2],[2,2]],
  [[0,0],[2,0],[1,1],[0,2],[2,2]],[[0,0],[2,0],[0,1],[2,1],[0,2],[2,2]],
  [[0,0],[1,0.43],[2,0.86],[0,1.35],[2,1.35],[0,2.1],[2,2.1]],
  [[0,-.1],[2,-.1],[0,.63],[2,.63],[0,1.36],[2,1.36],[0,2.1],[2,2.1]],
  [[0,0],[1,0],[2,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2]]
];
function glyph(s,x,y,size,color,weight=800) {
  return '<text x="'+x+'" y="'+y+'" text-anchor="middle" font-family="KaiTi,STKaiti,SimSun,serif" font-weight="'+weight+'" font-size="'+size+'" fill="'+color+'">'+s+'</text>';
}
function suit(s,n,isRed) {
  if (s==='z') {
    if (n===5) return '<rect x="5.5" y="7" width="20" height="28" rx="2" stroke="#315e9a" stroke-width="2.6" fill="none"/><rect x="8" y="9.5" width="15" height="23" rx="1" stroke="#819ecd" stroke-width=".8" fill="none"/>';
    return glyph(' 東南西北白發中'[n],15.5,30,26,n===7?red:n===6?green:'#162f3a');
  }
  if (s==='m') return glyph(' 一二三四五六七八九'[n],15.5,19,20,isRed?red:'#172e45')+glyph('萬',15.5,37,18.5,red);
  if (s==='s' && n===1) return '<path d="M12 7q5-5 9 2l6 2-6 1q-1 5 2 9l-6 9-9 7 4-13-6 5q0-9 8-14l2-4z" fill="#0a7253"/><path d="M19 17Q18 25 8 29L14 18Z" fill="#145481"/><path d="M13 33l10-12-5 15z" fill="#03855d"/><circle cx="18" cy="9" r="1.6" fill="#fae5a4"/><path d="M12 7l4-4 3 3z" fill="#c43b34"/>';
  if (s==='p' && n===1) return '<g transform="translate(15.5 21)"><circle r="12" fill="'+blue+'"/><circle r="9.5" fill="none" stroke="#fffaf2" stroke-dasharray="2 1.7" stroke-width="2.6"/><circle r="6.5" fill="'+red+'" stroke="#fff" stroke-width="1.5"/><circle r="2.4" fill="#fff4db"/></g>';
  return dots[n].map(([x,y],i)=>{
    const color = isRed?red : (n===5&&i===2)||(n===3&&i===1)||(n===7&&i<3)?red:
      s==='s'?(n===9&&y===1?blue:green):n===2?(i?blue:green):n===6?(i<2?green:red):n===9?([green,red,blue][y]):(x===y||n===8?blue:green);
    const X=15.5+(x-1)*(n>=7?8.6:6.9),Y=21+(y-1)*(n===2?9:n<6?10:12);
    if (s==='p') {
      const r=n===2?6.5:n<6?5.4:n===6?4.7:3.85;
      return '<g transform="translate('+X+' '+Y+')" fill="'+color+'"><circle r="'+r+'"/><circle r="'+(r*.52)+'" stroke="#fff8e8" stroke-width="1.1"/></g>';
    }
    const size=n===2?1.27:n<6?1.12:n<7?.94:n===9?.9:.73;
    return '<g transform="translate('+X+' '+Y+') scale('+size+')" fill="'+color+'"><rect x="-2.2" y="-5.8" width="4.4" height="11.6" rx="1.6"/><path d="M-3-4h6M-3 0h6m-6 4h6" stroke="'+color+'" stroke-width="2.1" stroke-linecap="round"/><path d="M-.6-4v8" stroke="#fffce1" stroke-width=".8"/></g>';
  }).join('');
}
const faces = new Map();
function tile(t,classes='') {
  const key=t.slice(0,2);
  if (!faces.has(key)) {
    const name=tileName(key);
    const face='<svg aria-hidden="true" viewBox="0 0 31 42">'+suit(key[0],+key[1]||5,key[1]==='0')+'</svg>';
    faces.set(key,{name,face});
  }
  const {name,face}=faces.get(key);
  return '<span class="tile '+classes+(key[1]==='0'?' red':'')+'" role="img" title="'+name+'" aria-label="'+name+'">'+face+'</span>';
}
module.exports = {icon,esc,badge,tile};
