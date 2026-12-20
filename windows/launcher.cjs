'use strict';
// Run from the extracted Windows bundle. Only "setup" can fetch an asset.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const ranked=path.join(root,'ranked'),practice=path.join(root,'practice');
const main='段位四人南助手.exe',resume='续接银之间四人南.exe';
const picker='切换策略.exe',training='四麻人机助手.exe';
const encoder=path.join(ranked,'mortal','encoder.wasm');
const url='https://raw.githubusercontent.com/lietxia/my_mortal/f2dc4603d3fed49727be0ba053d7ffa93de67891/step4/public/wasm/mortal_wasm_bg.wasm';
const mirror='https://cdn.jsdelivr.net/gh/lietxia/my_mortal@f2dc4603d3fed49727be0ba053d7ffa93de67891/step4/public/wasm/mortal_wasm_bg.wasm';
const sha='c6cfac5a374ed7f2441aa97e04075e2390b487810cee89ff15c8c6bb127b1a61';
const strategies=['mix50','582500','classic','298k','s42'];
const pref=path.join(ranked,'strategy.txt');
const digest=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const helperHome=()=>process.env.MAHJONG_HELPER_HOME||path.join(os.homedir(),'Downloads','mahjong-helper-v0.2.8-win64-x64');

// Never print identifiers, credentials, log contents, user paths, or raw parse errors.
function helperState(home=helperHome()) {
  let configured=false,directory=false,hasLog=false;
  try {
    const config=path.join(home,'config.json');
    if(fs.statSync(config).size<=1024*1024) {
      const ids=JSON.parse(fs.readFileSync(config,'utf8').replace(/^\uFEFF/,'')).majsoul_account_ids;
      configured=Array.isArray(ids)&&ids.length>0&&ids.every(n=>Number.isSafeInteger(n)&&n>0);
    }
  }catch{}
  try {
    const entries=fs.readdirSync(path.join(home,'log'),{withFileTypes:true});
    directory=true;
    hasLog=entries.some(f=>f.isFile()&&/^gamedata-\d{8}-\d{6}\.log$/.test(f.name));
  }catch{}
  return {configured,directory,hasLog,ready:configured&&directory&&hasLog};
}
function verify(rootDir,manifest) {
  for(const [file,hash] of Object.entries(manifest.files)) {
    if(!/^[a-f0-9]{64}$/.test(hash)||file.includes('..')||path.isAbsolute(file))throw Error('文件清单无效');
    const p=path.join(rootDir,file);
    if(!fs.existsSync(p)||digest(p)!==hash)throw Error('文件缺失或校验失败，请重新解压完整包。文件 '+file);
  }
}
function installEncoder(file=encoder,local=process.env.RIICHI_ENCODER_FILE) {
  if(fs.existsSync(file)) {
    if(digest(file)!==sha)throw Error('encoder.wasm 校验失败。请移走损坏的文件，然后重新运行 setup。');
    return;
  }
  const temp=file+'.'+crypto.randomUUID()+'.part';
  try {
    if(local)fs.copyFileSync(local,temp,fs.constants.COPYFILE_EXCL);
    else {
      console.log('正在从上游下载固定版本的编码器（约 880 KB）');
      const curl=path.join(process.env.SystemRoot,'System32','curl.exe');
      for(const src of [url,mirror]) {
        const r=spawnSync(curl,['-q','-fsSL','--connect-timeout','12','--max-time','75','--proto','=https','--proto-redir','=https',
          '--max-filesize','879599','--output',temp,src],{windowsHide:true,timeout:80000,stdio:'ignore'});
        if(r.status===0&&fs.existsSync(temp)&&digest(temp)===sha)break;
        if(src===mirror)throw Error('编码器下载或校验失败。请检查网络或用 RIICHI_ENCODER_FILE 指定离线文件。');
        console.log('上游文件未通过检查，尝试从 jsDelivr 获取同一版本。');
      }
    }
    if(fs.statSync(temp).size!==879599||digest(temp)!==sha)throw Error('下载的编码器校验失败，未安装。');
    fs.copyFileSync(temp,file,fs.constants.COPYFILE_EXCL);
  }finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}
}
function run(dir,exe,args,live=false) {
  const env={...process.env};
  delete env.NODE_PATH;delete env.NODE_OPTIONS;
  if(!live)env.MAHJONG_HELPER_HOME=path.join(root,'__selftest_no_game__');
  const r=spawnSync(path.join(dir,exe),args,{cwd:dir,env,stdio:'inherit',windowsHide:!live,
    ...(live?{}:{timeout:30000})});
  if(r.status!==0) {
    if(args.includes('--check-model')) {
      const system=path.join(process.env.SystemRoot,'System32');
      const missing=['msvcp140.dll','msvcp140_1.dll','vcruntime140.dll','vcruntime140_1.dll']
        .filter(name=>!fs.existsSync(path.join(system,name)));
      if(missing.length)throw Error('系统缺少 '+missing.join('、')+'。请按 windows/README.md 安装微软 Visual C++ x64 运行库后重试。');
    }
    throw Error(exe+' 未正常完成，请检查上方提示。');
  }
}
function checks() {
  for(const [dir,exe] of [[practice,training],[ranked,main],[ranked,resume]])run(dir,exe,['--self-test']);
  run(ranked,picker,['--self-test']);
  run(ranked,main,['--check-model']);
  const id=fs.readFileSync(pref,'utf8').replace(/^\uFEFF/,'').trim();
  if(['mix50','582500'].includes(id))run(ranked,resume,['--check-model']);
  console.log(JSON.stringify({selfTest:'passed',strategy:id,mouseInput:false}));
}
function cli(args) {
  const [cmd='check',choice]=args;
  if(!['setup','check','doctor','strategy','practice','start','resume'].includes(cmd)||
     args.length>(cmd==='strategy'?2:1)||(choice&&!strategies.includes(choice)))
    throw Error('用法：riichi.cmd setup | check | doctor | strategy [mix50|582500|classic|298k|s42] | practice | start | resume');
  if(process.platform!=='win32'||process.arch!=='x64')throw Error('需要 Windows x64');
  verify(root,JSON.parse(fs.readFileSync(path.join(__dirname,'manifest.json'),'utf8')));
  if(cmd==='setup') {
    installEncoder();
    if(!fs.existsSync(pref))fs.writeFileSync(pref,'mix50\n',{flag:'wx'});
  }
  if(cmd==='strategy'&&choice)run(ranked,picker,['--set',choice]);
  if(cmd==='strategy') {
    console.log('策略 '+fs.readFileSync(pref,'utf8').trim());
    if(choice)run(ranked,main,['--check-model']);
    return;
  }
  if(cmd!=='practice' && (!fs.existsSync(encoder)||digest(encoder)!==sha))
    throw Error('请先执行 riichi.cmd setup 准备并校验 encoder.wasm。');
  if(cmd==='setup'||cmd==='check'||cmd==='doctor') {
    checks();
    if(cmd==='doctor') {
      const h=helperState();
      console.log(JSON.stringify({helper:h}));
      if(!h.ready) {
        console.error('日志前置条件不完整。请检查 MAHJONG_HELPER_HOME、config.json 和 log 目录。');
        process.exitCode=3;
      }else console.log('已发现本机配置和日志。仍需确认牌局记录会随新对局更新。');
    }else console.log('自检完成，未打开游戏。运行 riichi.cmd doctor 可检查本机日志环境。');
    return;
  }
  const h=helperState();
  if(!h.configured||!h.directory)throw Error('日志配置或目录缺失，请先执行 riichi.cmd doctor。');
  console.log('运行时将移动鼠标。F8 停止助手，游戏仍会继续计时。');
  if(cmd==='practice')run(practice,training,['--play'],true);
  else run(ranked,cmd==='start'?main:resume,['--play'],true);
}
if(require.main===module) {
  try{cli(process.argv.slice(2));}
  catch(e){console.error(e.code?'本机文件或目录不可用，错误代码 '+e.code:e.message);process.exitCode=1;}
}
module.exports={verify,helperState,installEncoder};
