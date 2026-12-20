'use strict';
const style=`:root{color-scheme:light;--ink:#17362f;--muted:#586e68;--green:#12634f;--pale:#e3f2e9;--line:#dde5df;--silk:#f5f6f2;--red:#a23e28}
*{box-sizing:border-box}body{margin:0;background:var(--silk);color:var(--ink);font:15px/1.6 "Segoe UI","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums}
main{max-width:1136px;margin:auto;padding:30px 32px 60px}.brand,.strip,header,nav{display:flex;align-items:center}.brand{font-weight:700;font-size:17px;gap:10px;border-bottom:1px solid #d4ded5;padding-bottom:17px}.brand i{background:var(--green);color:white;border-radius:6px;box-shadow:0 3px #98bcae;display:grid;place-items:center;width:25px;height:29px;font:normal 700 16px "Microsoft YaHei"}.brand span{font-weight:400;font-size:13px;color:var(--muted);margin-left:auto}
h1,h2,h3,p{margin:0}h1{font:700 clamp(26px,4vw,38px)/1.35 "Microsoft YaHei",sans-serif;letter-spacing:-.035em;margin:25px 0 6px}h2{font-size:18px;line-height:1.5}p,small{color:var(--muted)}small{font-size:13px}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;border:1px solid var(--line);background:var(--line);margin:22px 0 16px;border-radius:14px;overflow:hidden}.stats div{background:white;padding:17px 22px}.stats div:first-child{background:#134e42;color:#fff}.stats div:first-child small{color:#c7e6d7}.stats strong{display:block;font-size:clamp(21px,2.6vw,31px);line-height:1.5;letter-spacing:-.025em}.stats span{font-size:14px}
.panel,article{background:white;border:1px solid var(--line);border-radius:14px;overflow:hidden}.panel h2{padding:18px 22px 0}.scroll{overflow-x:auto}svg{width:100%;padding:3px 14px 4px;display:block}text{font:12px "Segoe UI","Microsoft YaHei",sans-serif;fill:var(--muted)}.point{font-weight:600;fill:var(--green)}
.strip,header{justify-content:space-between;gap:12px;flex-wrap:wrap}.strip{margin:24px 0 12px}label{font-size:14px;color:var(--muted)}select,button{font:inherit;cursor:pointer;background:#fff;color:var(--ink);border:1px solid #cdd9d0;border-radius:8px;padding:7px 13px}button:hover,select:hover{border-color:var(--green)}:focus-visible{outline:3px solid #de8a32;outline-offset:2px}nav{gap:8px;flex-wrap:wrap;margin:0 0 14px}button[aria-pressed=true]{background:var(--green);border-color:var(--green);color:white}
header{padding:18px 22px}h2 small{font-weight:400;margin-left:12px}header p{margin-top:4px;font-size:14px}.score{font-size:17px;font-weight:600}.score b{display:inline-block;margin-left:10px;padding:3px 10px;border-radius:7px;font-size:15px}.g,td span{background:var(--pale);color:var(--green)}.r,.bad td span{background:#fff0e7;color:var(--red)}.unknown td span{background:#f0efe9;color:#5e5a42}
table{width:100%;border-spacing:0;border-collapse:collapse;text-align:left;font-size:14px}td,th{white-space:nowrap;padding:12px 14px;border-top:1px solid #e6ebe6}td:first-child,th:first-child{padding-left:22px;color:var(--muted)}th{background:#f1f4ef;color:#50645f;font-size:13px;font-weight:600}td:last-child,th:last-child{text-align:right;padding-right:22px}td span{display:inline-block;border-radius:5px;padding:2px 8px;font-size:13px}td.choice{font-weight:600}.key .choice{color:var(--green)}tr:hover td{background:#fafbf7}details{max-width:200px}summary{cursor:pointer;color:var(--green)}details small{display:block;white-space:normal;min-width:135px;line-height:1.8;margin-top:5px}.empty{padding:22px;border-top:1px solid var(--line)}footer{font-size:13px;margin-top:22px}footer p{margin:6px 0}
@media(max-width:700px){main{padding:20px 14px 34px}.stats{grid-template-columns:1fr 1fr}.stats div{padding:13px 15px}.brand span{font-size:12px}.strip{margin-top:15px}header{padding:15px}.score{font-size:15px}button{font-size:14px;padding:6px 10px}td,th{padding:10px}td:first-child,th:first-child{padding-left:12px}}
.hint{display:none}@media(max-width:780px){.hint{display:inline;font-size:12px}.scroll{scrollbar-width:thin;scrollbar-color:#77968b #eff3f1}.scroll td:nth-child(3),.scroll th:nth-child(3){position:sticky;left:0;background:#f7fbf8;border-right:1px solid var(--line)}}
@media print{body{background:white}article[hidden]{display:block!important}article{margin-bottom:12px;break-before:page}.scroll{overflow:visible}td,th{font-size:10px;padding:6px}nav,.strip,.hint{display:none}svg{min-width:0!important}}`;
const logic=`(()=>{
  const nav=[...document.querySelectorAll('nav button')];
  const hands=[...document.querySelectorAll('article')];
  const filter=document.querySelector('#filter');
  function apply(){
    const v=filter.value;
    for(const article of hands){
      let visible=0;
      for(const row of article.querySelectorAll('tbody tr')){
        row.hidden=(v==='key'&&!row.classList.contains('key'))||(v==='check'&&row.classList.contains('ok'));
        if(!row.hidden)visible++;
      }
      article.querySelector('.empty').hidden=visible>0;
    }
  }
  function openHand(i){
    nav.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
    hands.forEach((h,j)=>h.hidden=i!==j);
  }
  nav.forEach((b,i)=>b.addEventListener('click',()=>openHand(i)));
  filter.addEventListener('change',apply);
  openHand(0);
  apply();
})();`;
module.exports={style,logic};
