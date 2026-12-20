'use strict';
const path=require('node:path');
const {Worker,MessageChannel,receiveMessageOnPort}=require('node:worker_threads');
const {requireThat:check}=require('../../lib/input');

function load(home) {
  const {port1,port2}=new MessageChannel(),gate=new Int32Array(new SharedArrayBuffer(4));
  const worker=new Worker(path.join(home,'worker.cjs'),{
    workerData:{port:port2,gate:gate.buffer},transferList:[port2]
  });
  let closed=false;
  function close() {
    if(closed)return;
    closed=true;
    port1.postMessage(null);
    port1.close();
    worker.unref();
  }
  worker.once('error',close);
  function infer(input) {
    check(!closed,'三麻模型进程已关闭');
    const line=JSON.stringify(input);
    check(line.length<64000,'三麻模型输入过长');
    Atomics.store(gate,0,0);
    port1.postMessage(line);
    if(Atomics.wait(gate,0,0,3200)==='timed-out') {
      close();
      throw Error('三麻模型响应超时');
    }
    const output=receiveMessageOnPort(port1)?.message;
    check(output && !output.error && Array.isArray(output.counts) && Array.isArray(output.red),
      '三麻模型未能核对牌局');
    return output;
  }
  return {infer,close};
}
module.exports={load};
