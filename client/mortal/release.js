'use strict';
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const catalog=require('./catalog.json');
const {checked}=require('./runtime');
const files={...catalog.runtime,...catalog.notices};
for(const [id,spec] of Object.entries(catalog.models))if(spec.sha)files[id+'.onnx']=spec.sha;
function install(root,dest,csc,east=false) {
  const source=path.join(root,'artifacts','mortal-v4'),dir=path.join(dest,'mortal');
  fs.mkdirSync(dir,{recursive:true});
  for(const [name,sha] of Object.entries(files)) {
    if(east && name.endsWith('.onnx') && name!=='582500.onnx')continue;
    if(!fs.existsSync(path.join(source,name)))
      throw Error('缺少 '+name+'。请先运行 python client/mortal/prepare.py 准备模型。');
    const data=checked(source,name,sha);
    fs.writeFileSync(path.join(dir,name),data);
  }
  if(!east)execFileSync(csc,['/nologo','/optimize+','/warnaserror+','/codepage:65001','/platform:x64',
    '/target:winexe','/r:System.Drawing.dll','/r:System.Windows.Forms.dll','/r:System.Web.Extensions.dll',
    '/resource:catalog.json,catalog.json','/out:'+path.join(dest,'切换策略.exe'),'Picker.cs'],
    {cwd:__dirname,stdio:'inherit',windowsHide:true});
  fs.appendFileSync(path.join(dest,'THIRD-PARTY-NOTICES.txt'),'\n\n'+fs.readFileSync(path.join(__dirname,'notices.txt'),'utf8'));
  return east?[]:['切换策略.exe',...Object.keys(files).map(f=>'mortal/'+f)];
}
module.exports={install,files};
