'use strict';

// Single local diagnostic. No background process or game window control.
const {findPractice,findMatch,evaluate,current}=require('./lib/practice');
const {audit,auditCsv,fmt}=require('./lib/practice-report');
const usage='使用 node review.js [--review|--turn|--match] [full|call|safe|speed]';
try {
  const [mode='--review',strategy='full',file,...rest]=process.argv.slice(2);
  if (rest.length || file!==undefined && (mode!=='--match'||!file.toLowerCase().endsWith('.csv')))
    throw Error('只有整场复盘可指定新的 CSV 文件');
  if (mode==='--turn') console.log(JSON.stringify(current(strategy)));
  else if (mode==='--match') {
    const report=audit(findMatch(),strategy);
    const moves=report.flatMap(h=>h.moves);
    console.table(report.map(h=>({局次:h.round,本场:h.honba,自风:h.wind,结果:h.result,
      局前:h.before,局后:h.after??'未知',决策:h.moves.length,一致:h.matches,未确认:h.unknown})));
    console.log(report[0].strategy+' · '+report.length+' 局 · 逐步复算 '+moves.length+' 次 · 与记录一致 '+
      moves.filter(d=>d.match===true).length+' 次 · 未确认 '+moves.filter(d=>d.match==null).length+' 次');
    if (file) {
      try { require('node:fs').writeFileSync(file,auditCsv(report),{flag:'wx'}); }
      catch (e) {
        if (e.code==='EEXIST') throw Error('CSV 文件已存在，请改用其他文件名');
        throw Error('写入失败，请检查输出目录和写入权限');
      }
      console.log('已导出逐步复盘 CSV');
    }
  }
  else if (mode==='--review'){
    const {wind,decisions}=evaluate(findPractice(),strategy);
    const discards=decisions.filter(d=>d.played?.tile);
    const calls=decisions.filter(d=>d.legal.some(t=>[2,3,5].includes(t)));
    console.table(decisions.map((d,i)=>({序号:i+1,本地策略:fmt(d),实际操作:fmt(d.played),一致:d.match==null?'待定':d.match?'是':'否',毫秒:d.ms})));
    console.log('四麻练习 · 本家'+wind+' · '+decisions.length+' 次决策 · 相同舍牌及立直 '+discards.filter(x=>x.match).length+'/'+discards.length+
      ' · 相同鸣牌取舍 '+calls.filter(x=>x.match).length+'/'+calls.length);
  } else throw Error(usage);
} catch(e) {
  // Do not echo raw file paths, unexpected log payloads or parser exceptions.
  const safe=/^[\u4e00-\u9fffA-Za-z0-9 ，.|[\]-]+$/.test(e.message) && /[\u4e00-\u9fff]/.test(e.message);
  console.error(safe?e.message:'无法解析本机练习记录，请检查日志和配置');
  process.exitCode=1;
}
