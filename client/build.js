'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {build}=require('esbuild');
const root=path.resolve(__dirname,'..');
const stage=process.argv.includes('--stage');
const portable=process.argv.includes('--portable');
const east=process.argv.includes('--silver-east');
const sanma=process.argv.includes('--silver-sanma');
if(portable&&(east||sanma||stage||process.argv.includes('--zip')))
  throw Error('便携版请使用 npm run pack:windows');
if(sanma&&(!stage||east||process.argv.includes('--ranked')||process.argv.includes('--zip')))
  throw Error('三麻只使用独立目录和 --stage --silver-sanma');
if(east&&!stage)throw Error('银之间四人东仅使用独立测试目录，请加 --stage');
const ranked=process.argv.includes('--ranked')||east||sanma;
const rejoinExe='续接银之间四人南.exe';
const product=sanma?'银之间三人南助手':east?'银之间四人东助手':ranked?'段位四人南助手':'四麻人机助手';
const dest=portable?path.join(root,'artifacts','win-package',ranked?'ranked':'practice'):
  path.join(root,stage?'artifacts':'dist',stage?(sanma?'silver-sanma-check':east?'silver-east-check':ranked?'ranked-check':'client-check'):product);
const exe=path.join(dest,product+'.exe');
async function compile(){
  fs.mkdirSync(dest,{recursive:true});
  await build({
    entryPoints:[path.join(__dirname,sanma?'sanma/bridge.js':'bridge.js')],platform:'node',target:'node20',
    define:{RANKED_BUILD:String(ranked),SILVER_EAST_BUILD:String(east)},
    bundle:true,format:'cjs',charset:'utf8',outfile:path.join(dest,'decision.cjs'),
    plugins:[{name:'full-player-only',setup(b){
      b.onLoad({filter:/[\\/]legacy[\\/]index\.js$/},()=>({contents:'module.exports=()=>undefined;'}));
    }}]
  });
  const csc=path.join(process.env.WINDIR,'Microsoft.NET','Framework64','v4.0.30319','csc.exe');
  const files=fs.readdirSync(__dirname).filter(f=>f.endsWith('.cs')).sort();
  function native(target,defines) {
    execFileSync(csc,['/nologo','/optimize+','/warnaserror+','/codepage:65001','/platform:x64',
      '/define:'+defines+(portable?';PORTABLE;AUTO_CLOSE':stage && ranked?';AUTO_CLOSE':''),
      '/r:System.Drawing.dll','/r:System.Web.Extensions.dll','/out:'+target,...files],
      {cwd:__dirname,stdio:'inherit',windowsHide:true});
  }
  native(exe,sanma?'RANKED;SILVER_SANMA':east?'RANKED;SILVER_EAST':ranked?'RANKED':'PRACTICE');
  if(ranked&&!east&&!sanma)native(path.join(dest,rejoinExe),'RANKED;REJOIN_SILVER');
  fs.copyFileSync(path.join(root,'THIRD-PARTY-NOTICES.txt'),path.join(dest,'THIRD-PARTY-NOTICES.txt'));
  if(sanma) {
    native(path.join(dest,'续接银之间三人南.exe'),'RANKED;SILVER_SANMA;REJOIN_SILVER');
    const models=path.join(root,'artifacts','sanma-data');
    for(const name of ['mortal3p.npz','libriichi3p.pyd'])
      fs.copyFileSync(path.join(models,name),path.join(dest,name));
    for(const name of ['worker.cjs','engine.py','使用说明.md'])
      fs.copyFileSync(path.join(__dirname,'sanma',name),path.join(dest,name));
    fs.copyFileSync(path.join(models,'Mortal-LICENSE.txt'),path.join(dest,'Mortal-LICENSE.txt'));
    console.log('已生成 '+exe);
    return;
  }
  fs.copyFileSync(path.join(__dirname,east?'银之间四人东.md':ranked?'段位四人南.md':'使用说明.md'),path.join(dest,'使用说明.md'));
  const extras=ranked?require('./mortal/release').install(root,dest,csc,east):[];
  if(ranked&&!east)extras.push(rejoinExe);
  if (process.argv.includes('--zip')&&!stage) {
    // Allow-list the release files. Never copy play history or machine settings.
    const files=[product+'.exe','decision.cjs','THIRD-PARTY-NOTICES.txt','使用说明.md',...extras];
    const archive=ranked?'段位四人南助手.zip':'四麻人机助手-半庄版.zip';
    const temp=path.join(path.dirname(dest),archive+'.'+process.pid+'.tmp');
    try {
      execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
        "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; "+
        "$zip=[IO.Compression.ZipFile]::Open($env:RIICHI_ZIP_TEMP,'Create'); try { foreach ($entry in @("+
        files.map(f=>"'"+f+"'").join(',')+")) { [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile("+
        "$zip,(Join-Path $PWD $entry),$entry,'Fastest') } } finally { $zip.Dispose() }"],
        {cwd:dest,env:{...process.env,RIICHI_ZIP_TEMP:temp},stdio:'inherit',windowsHide:true});
      fs.renameSync(temp,path.join(path.dirname(dest),archive));
    } finally {if(fs.existsSync(temp))fs.unlinkSync(temp);}
  }
  console.log('已生成 '+exe);
}
compile().catch(e=>{console.error(e.message);process.exitCode=1;});
