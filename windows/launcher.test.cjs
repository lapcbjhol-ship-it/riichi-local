'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {helperState,verify,installEncoder}=require('./launcher.cjs');
const temp=t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'riichi-launch-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  return root;
};
test('日志检查不读取牌谱内容，也不返回账号或路径',t=>{
  const root=temp(t);
  assert.equal(helperState(root).ready,false);
  fs.mkdirSync(path.join(root,'log'));
  const config=path.join(root,'config.json');
  fs.writeFileSync(config,'{"majsoul_account_ids":[]}');
  assert.equal(helperState(root).configured,false);
  fs.writeFileSync(config,'\uFEFF{"majsoul_account_ids":[10101]}');
  assert.equal(helperState(root).hasLog,false);
  fs.writeFileSync(path.join(root,'log','gamedata-20000101-120000.log'),'PRIVATE');
  assert.deepEqual(helperState(root),{configured:true,directory:true,hasLog:true,ready:true});
  fs.writeFileSync(config,'PRIVATE');
  assert.equal(helperState(root).configured,false);
});
test('拒绝损坏的文件和跨目录清单',t=>{
  const root=temp(t),sha='e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
  const manifest={files:{'sample.bin':sha}};
  assert.throws(()=>verify(root,manifest));
  fs.writeFileSync(path.join(root,'sample.bin'),'');
  verify(root,manifest);
  fs.writeFileSync(path.join(root,'sample.bin'),'changed');
  assert.throws(()=>verify(root,manifest));
  assert.throws(()=>verify(root,{files:{'../invalid':sha}}));
});
test('离线编码器校验失败不落地，不覆盖已有文件',t=>{
  const root=temp(t),source=path.join(root,'invalid.bin'),dest=path.join(root,'encoder.wasm');
  fs.writeFileSync(source,'invalid');
  assert.throws(()=>installEncoder(dest,source),/校验失败/);
  assert.deepEqual(fs.readdirSync(root),['invalid.bin']);
  fs.writeFileSync(dest,'original');
  assert.throws(()=>installEncoder(dest,source),/校验失败/);
  assert.equal(fs.readFileSync(dest,'utf8'),'original');
});
test('源码安装保留手动下载的损坏 ZIP，拒绝解压且不联网重下',{skip:process.platform!=='win32'},t=>{
  const dir=path.join(temp(t),'安装自检 with spaces');
  fs.mkdirSync(path.join(dir,'windows'),{recursive:true});
  fs.copyFileSync(path.join(__dirname,'../riichi.cmd'),path.join(dir,'riichi.cmd'));
  fs.copyFileSync(path.join(__dirname,'release.sha256'),path.join(dir,'windows','release.sha256'));
  const zip=path.join(dir,'riichi-local-win-x64.zip');
  fs.writeFileSync(zip,'incomplete');
  const child=spawnSync(path.join(process.env.SystemRoot,'System32','cmd.exe'),['/d','/c','riichi.cmd','setup'],
    {cwd:dir,windowsHide:true,encoding:'utf8',timeout:20000});
  assert.ifError(child.error);
  assert.equal(child.status,1);
  assert.match(child.stderr,/Release checksum mismatch/);
  assert.doesNotMatch(child.stdout,/Downloading Windows bundle/);
  assert.equal(fs.readFileSync(zip,'utf8'),'incomplete');
  assert.equal(fs.existsSync(path.join(dir,'dist','win-v1.0.0')),false);
});
