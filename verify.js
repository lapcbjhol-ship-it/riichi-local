'use strict';

const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {unpack,unpackBatch} = require('./lib/archive');
const {aggregate,summaryCsv,resultsCsv} = require('./lib/stats');
const {verifyReplay} = require('./lib/replay');

function verify(dir) {
  const read = name=>fs.readFileSync(path.join(dir,name),'utf8');
  const data=JSON.parse(read('results.json'));
  const {options,rows}=unpackBatch(data);
  const t=aggregate(rows);
  assert.deepEqual(data.total,t);
  assert.deepEqual(JSON.parse(read('config.json')),options);
  assert.equal(t.games,options.games);
  assert.equal(read('summary.csv'),summaryCsv(options,t));
  assert.equal(read('matches.csv'),resultsCsv(options,rows));
  const hasReplays=fs.existsSync(path.join(dir,'replays'));
  const counts={games:t.games,hands:t.hands,draws:t.draws,verifiedReplays:0,events:0,doubleRon:0,tsumo:0,ron:0};
  if (!hasReplays) return counts;
  let first;
  for (const row of rows){
    const file='replays/'+String(row.index+1).padStart(5,'0')+'.json';
    const replay=unpack(JSON.parse(read(file)));
    assert.deepEqual(replay.options,options,file);
    assert.deepEqual(replay.row,row,file);
    verifyReplay(replay.paipu);
    if (options.paired) {
      if (row.index%4===0) first=replay.paipu.log[0][0];
      else assert.deepEqual(replay.paipu.log[0][0],first,file);
    }
    counts.verifiedReplays++;
    for(const log of replay.paipu.log){
      counts.events+=log.length;
      if(log.at(-2).hule)counts.doubleRon++;
      for(const e of log)if(e.hule) {
        if (e.hule.baojia==null)counts.tsumo++;
        else counts.ron++;
      }
    }
  }
  assert.equal(counts.verifiedReplays,counts.games);
  assert.equal(counts.tsumo+counts.ron-counts.doubleRon+counts.draws,t.hands);
  assert.equal(counts.ron-counts.doubleRon,t.stats.reduce((s,p)=>s+p.dealIn,0));
  return counts;
}
if(require.main===module){
  if (!process.argv[2]) {console.error('用法 node verify.js 输出目录');process.exitCode=1;}
  else console.log(verify(process.argv[2]));
}
module.exports={verify};
