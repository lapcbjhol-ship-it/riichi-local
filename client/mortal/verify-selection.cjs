'use strict';
// Verify the actual x64 executables in an isolated release tree, with no game,
// window capture, live helper, or access to the user's settings or session logs.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const catalog=require('./catalog.json');
const release=path.resolve(process.argv[2]||path.join(__dirname,'../../artifacts/ranked-check'));
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'四人南 选择器-'));
const dest=path.join(temp,'mortal'),preference=path.join(temp,'strategy.txt');
function run(exe,args,expected=0){
  const child=spawnSync(path.join(temp,exe),args,{env:{...process.env,MAHJONG_HELPER_HOME:path.join(temp,'not-a-log-directory'),
    NODE_PATH:'',NODE_OPTIONS:''},cwd:temp,windowsHide:true,timeout:12000,encoding:'utf8'});
  assert.ifError(child.error);
  assert.equal(child.status,expected,[exe,...args,child.stdout,child.stderr].join(' '));
  return child.stdout;
}
const set=(id,status=0)=>run('切换策略.exe',['--set',id],status);
const checkModel=(code=0)=>run('段位四人南助手.exe',['--check-model'],code);
const picker=()=>run('切换策略.exe',['--self-test']);
const p=f=>path.join(dest,f);
const copy=(folder,name)=>{
  const source=path.join(release,folder,name),target=path.join(temp,folder,name);
  try{fs.linkSync(source,target);}catch{fs.copyFileSync(source,target);}
};
try {
  fs.mkdirSync(dest);
  for(const f of ['段位四人南助手.exe','切换策略.exe','decision.cjs'])copy('',f);
  for(const f of ['encoder.wasm','onnxruntime.dll','onnxruntime_binding.node','582500.onnx','298k.onnx','s42.onnx'])copy('mortal',f);
  assert.equal(catalog.default,'582500');
  assert.ok(checkModel().includes(catalog.models[catalog.default].label));
  picker();
  for(const id of ['298k','s42','classic','mix50','582500']){
    set(id);
    assert.equal(fs.readFileSync(preference,'utf8').trim(),id);
    picker();
    const stdout=checkModel();
    assert.ok(stdout.includes(catalog.models[id].label));
    console.log(id,'识别、加载和本机启动自检通过');
  }
  set('invalid',2);
  assert.equal(fs.readFileSync(preference,'utf8').trim(),catalog.default);
  fs.writeFileSync(preference,'..\\invalid\n');assert.match(checkModel(2),/策略名称无效/);
  set('582500');
  // Unlink the temporary hard link before deliberately writing a broken model.
  fs.unlinkSync(p('582500.onnx'));
  assert.match(checkModel(2),/缺少 582500\.onnx/);
  set('mix50',2);
  fs.writeFileSync(preference,'mix50\n');
  assert.match(checkModel(2),/缺少 582500\.onnx/);
  fs.writeFileSync(p('582500.onnx'),'not a model',{flag:'wx'});
  assert.match(checkModel(2),/582500\.onnx 校验失败/);
  set('classic');set('582500',2);set('mix50',2);
  assert.equal(fs.readFileSync(preference,'utf8').trim(),'classic');
  fs.unlinkSync(p('encoder.wasm'));
  fs.unlinkSync(p('onnxruntime_binding.node'));
  fs.unlinkSync(p('onnxruntime.dll'));
  assert.ok(checkModel().includes('原版综合攻守'));
  assert.equal(fs.existsSync(path.join(temp,'运行记录')),false);
  console.log('配置异常、缺失或损坏时拒绝静默回退，原版可单独使用。未启动牌桌。');
} finally {
  // temp is always the unique, newly created directory owned by this test.
  assert.equal(path.dirname(temp),path.resolve(os.tmpdir()));
  assert.ok(path.basename(temp).startsWith('四人南 选择器-'));
  fs.rmSync(temp,{recursive:true,force:true,maxRetries:3});
}
