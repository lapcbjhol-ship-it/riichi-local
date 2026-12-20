#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {config,IDS,BOTS,MODES,int} = require('./lib/config');
const {summaryCsv,resultsCsv,overview} = require('./lib/stats');
const {runBatch} = require('./lib/batch');
const {archive,batchArchive} = require('./lib/archive');
const {parseArgs} = require('node:util');

async function main(){
  const {values:v} = parseArgs({options:{
    mode:{type:'string'}, games:{type:'string'}, seed:{type:'string'}, players:{type:'string'},
    jobs:{type:'string'}, paired:{type:'boolean'}, out:{type:'string'},
    replays:{type:'boolean'},help:{type:'boolean',short:'h'}
  }});
  if (v.help) {
    console.log([
      '四风牌室 · 本地日麻自战',
      'node cli.js --mode hanchan --games 20 --seed 2026 --jobs 4 --paired --out results',
      '--mode hand | east | hanchan   单局、东风、半庄',
      '--players full,call,safe,speed   四家策略，按 A 到 D 排列，允许重复',
      '--games 1..10000   --seed 0..4294967295   --jobs 1..16',
      '--paired    四场一组共用牌山序列并轮换起庄，建议场数为 4 的倍数',
      '--out 目录   写入新目录，不覆盖已有目录。省略时只打印统计',
      '--replays   逐场保存可导入页面的 JSON 牌谱，需配合 --out'
    ].join('\n'));
    return;
  }
  const options = {};
  if (v.mode!==undefined) options.mode=v.mode;
  if (v.players!==undefined) options.players=v.players.split(',').map(k=>k.trim());
  for (const k of ['seed','games']) if (v[k]!==undefined) options[k]=v[k].trim()?Number(v[k]):NaN;
  if (v.paired) options.paired=true;
  const c = config(options);
  const jobs = int(v.jobs===undefined?Math.min(os.availableParallelism(),4):Number(v.jobs),1,16,'并行数');
  if (v.replays && !v.out) throw Error('--replays 需要指定 --out');
  const dir = v.out ? path.resolve(v.out) : null;
  const write = (file,str)=>fs.writeFileSync(path.join(dir,file),str,{flag:'wx'});
  if (dir) {
    fs.mkdirSync(path.dirname(dir),{recursive:true});
    if (fs.existsSync(dir)) throw Error('输出目录已存在，请另选新目录');
    fs.mkdirSync(dir);
    if (v.replays) fs.mkdirSync(path.join(dir,'replays'));
    write('config.json',JSON.stringify(c,null,2)+'\n');
  }
  const start=performance.now();
  console.log(MODES[c.mode]+' · '+c.games+' 场 · '+Math.min(c.games,jobs)+' 线程 · 种子 '+c.seed);
  if (c.paired && c.games%4) console.log('注意，最后一组不足四场。');
  const {rows,total} = await runBatch(c,{jobs,keep:v.replays,onResult:(row,paipu,done)=>{
    if (v.replays) write('replays/'+String(row.index+1).padStart(5,'0')+'.json',JSON.stringify(archive(c,row.index,paipu)));
    if (done%Math.max(1,Math.ceil(c.games/10))===0 || done===c.games)
      console.log(done+'/'+c.games+' 场已完成');
  }});
  if (dir) {
    write('summary.csv',summaryCsv(c,total));
    write('matches.csv',resultsCsv(c,rows));
    write('results.json',JSON.stringify(batchArchive(c,rows))+'\n');
  }
  console.table(overview(total).map(s=>({
    编号:IDS[s.id],策略:BOTS[c.players[s.id]].name,平均顺位:s.avgRank,平均终分:s.avgScore,
    平均PT:s.avgPt,一位率:s.firstRate,和牌率:s.winRate,放铳率:s.dealInRate,立直率:s.riichiRate,副露率:s.openRate
  })));
  console.log(total.games+' 场 · '+total.hands+' 局 · '+total.draws+' 局流局 · '+((performance.now()-start)/1000).toFixed(1)+' 秒');
  if (dir) console.log(dir);
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
