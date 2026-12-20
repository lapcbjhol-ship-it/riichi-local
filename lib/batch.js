'use strict';

const {Worker,isMainThread,parentPort} = require('node:worker_threads');
const {config,int} = require('./config');
const {aggregate} = require('./stats');
if (!isMainThread) {
  const task = require('./task');
  parentPort.on('message',msg=>task(msg,r=>parentPort.postMessage(r)));
}

async function runBatch(options,{jobs=1,keep=false,onResult}={}) {
  const c = config(options);
  int(jobs,1,16,'并行数');
  const rows = new Array(c.games);
  const pool = [];
  let next = 0, done = 0, stopped = false;
  try {
    await new Promise((resolve,reject)=>{
      function dispatch(w) {
        if (next<c.games && !stopped)
          w.postMessage({options:c,index:next++,keep});
      }
      for (let i=0;i<Math.min(c.games,jobs);i++) {
        const worker = new Worker(__filename);
        pool.push(worker);
        worker.on('message', m=>{
          if (stopped) return;
          try {
            if (m.type!=='result') throw Error(m.message || '子线程返回异常');
            rows[m.row.index] = m.row;
            done++;
            onResult?.(m.row, m.paipu, done);
            if (done===c.games) resolve();
            else dispatch(worker);
          } catch (e) { reject(e); }
        });
        worker.once('error',reject);
        worker.once('exit',code=>{
          if (!stopped && done<c.games) reject(Error('子线程提前退出 '+code));
        });
        dispatch(worker);
      }
    });
    return {rows,total:aggregate(rows)};
  } finally {
    stopped = true;
    await Promise.allSettled(pool.map(w=>w.terminate()));
  }
}
module.exports = {runBatch};
