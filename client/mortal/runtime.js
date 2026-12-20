'use strict';
const path=require('node:path');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {Tensor}=require('onnxruntime-common');
const {encoderModule}=require('./encoder');
const {choose}=require('./actions');
const {mixedStrategy}=require('./mix');
const catalog=require('./catalog.json');
const {requireThat:check}=require('../../lib/input');

function selected(home) {
  const file=path.join(home,'strategy.txt');
  const key=fs.existsSync(file)?fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'').trim():catalog.default;
  check(Object.hasOwn(catalog.models,key),'策略名称无效，请用切换策略重新设置');
  return key;
}
function checked(folder,name,sha) {
  const file=path.join(folder,name);
  check(fs.existsSync(file),'缺少 '+name+'，请完整解压或切换策略');
  const data=fs.readFileSync(file);
  check(createHash('sha256').update(data).digest('hex')===sha,name+' 校验失败，请重新解压');
  return data;
}
const initialized=new WeakSet();
function openSession(dir,bytes) {
  for(const name of ['onnxruntime_binding.node','onnxruntime.dll'])checked(dir,name,catalog.runtime[name]);
  // The pinned Node binding exposes the synchronous CPU API. Keep inference
  // inside this dedicated decision process, with no per-turn subprocess or IPC.
  const binding=require(path.join(dir,'onnxruntime_binding.node'));
  if(!initialized.has(binding)) {
    binding.initOrtOnce(3,Tensor);
    initialized.add(binding);
  }
  const session=new binding.InferenceSession();
  try {
    session.loadModel(bytes.buffer,bytes.byteOffset,bytes.byteLength,{
      executionProviders:['cpu'],intraOpNumThreads:1,interOpNumThreads:1,executionMode:'sequential',
      graphOptimizationLevel:'all',logSeverityLevel:3
    });
    const score=(obs,mask)=>{
      const feeds={obs:new Tensor('float32',obs,[1,1012,34]),mask:new Tensor('bool',mask,[1,46])};
      const q=session.run(feeds,{q:null},{}).q;
      check(q?.type==='float32' && q.dims.length===2 && q.dims[0]===1 && q.dims[1]===46,'模型输出格式无效');
      return q.data;
    };
    const mask=new Uint8Array(46);mask[0]=1;mask[1]=1;
    const result=score(new Float32Array(1012*34),mask);
    check(result.every((v,i)=>mask[i]?Number.isFinite(v):v===-Infinity),'模型动作屏蔽自检失败');
    return {score,close:()=>session.dispose()};
  } catch(err) {
    try {session.dispose()} catch {}
    throw err;
  }
}
function loadStrategy(home,seed) {
  const id=selected(home);
  const {label,model=id}=catalog.models[id];
  if(id==='classic')return {id,label,key:'ranked',close(){}};
  const dir=path.resolve(home,'mortal');
  const Encoder=encoderModule(checked(dir,'encoder.wasm',catalog.runtime['encoder.wasm']));
  const runtime=openSession(dir,checked(dir,model+'.onnx',catalog.models[model].sha));
  try {
    const net=Object.freeze({id:model,label:catalog.models[model].label,choose:view=>choose(view,Encoder,runtime.score)});
    const key=id==='mix50'?mixedStrategy(net,seed):net;
    return Object.freeze({id,label,key,close:runtime.close});
  } catch(err) {
    runtime.close();
    throw err;
  }
}
module.exports={loadStrategy,selected,checked};
