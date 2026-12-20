'use strict';
// A single local interpreter stays warm for the table. Do not pass file
// names, command-line arguments or environment overrides from a request.
const {workerData}=require('node:worker_threads');
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const path=require('node:path');
const port=workerData.port;
const gate=new Int32Array(workerData.gate);
const python=path.join(process.env.LOCALAPPDATA,'Programs','Python','Python312','python.exe');
const cp=spawn(python,['-I','-B','-u','engine.py'],{
  cwd:__dirname,windowsHide:true,stdio:['pipe','pipe','ignore']
});
let waiting=false,failed=false;
function reply(data) {
  if(!waiting)return;
  waiting=false;
  port.postMessage(data);
  Atomics.store(gate,0,1);
  Atomics.notify(gate,0);
}
function fail(){failed=true;reply(null);}
cp.once('error',fail);
cp.once('exit',fail);
cp.stdin.on('error',fail);
createInterface({input:cp.stdout,terminal:false}).on('line',line=>{
  if(!waiting || line.length>3000)return fail();
  try {reply(JSON.parse(line));}catch{fail();}
});
port.on('message',line=>{
  if(line===null) {
    cp.stdin.end();
    port.close();
    return;
  }
  waiting=true;
  if(failed)return fail();
  cp.stdin.write(line+'\n');
});
