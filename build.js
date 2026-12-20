'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {build} = require('esbuild');
const {DEMO} = require('./lib/config');
const {archive} = require('./lib/archive');
const {simulate} = require('./lib/engine');

const root=__dirname;
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const libraries=['majiang-ai','majiang-core'];
const licenses=libraries.map(name=>{
  const license=read('node_modules/@kobalab/'+name+'/LICENSE');
  return '@kobalab/'+name+'\nhttps://github.com/kobalab/'+name+'\n\n'+license.trim();
}).join('\n\n');
const legacyEntry=require.resolve('@kobalab/majiang-ai/legacy');
async function bundle(entry){
  const r = await build({
    absWorkingDir:root,entryPoints:[entry],bundle:true,platform:'browser',format:'iife',
    write:false,target:'es2022',charset:'utf8',minify:true,legalComments:'none',
    plugins:[{name:'legacy-selection',setup(b){
      b.onLoad({filter:/[\\/]legacy[\\/]index\.js$/},args=>{
        if (args.path!==legacyEntry) return;
        return {contents:"const bot = {'0004':require('./player-0004'),'0102':require('./player-0102'),'0201':require('./player-0201')}; module.exports = k=>bot[k];",resolveDir:path.dirname(legacyEntry)};
      });
    }}]
  });
  const text=r.outputFiles[0].text;
  if (/<\/script/i.test(text)) throw Error('打包脚本包含 HTML 终止标签');
  return text;
}
async function main(){
  const [main,worker] = await Promise.all([bundle('web/main.js'),bundle('web/worker.js')]);
  const example=JSON.stringify(archive(DEMO,0,simulate(DEMO).paipu)).replaceAll('<','\\u003c');
  const html=read('web/template.html')
    .replace('/*STYLE*/',()=>read('web/style.css'))
    .replace('__LICENSE__',()=>licenses.replaceAll('&','&amp;').replaceAll('<','&lt;'))
    .replace('__DEMO__',()=>example)
    .replace('__WORKER__',()=>worker)
    .replace('/*MAIN*/',()=>main);
  fs.writeFileSync(path.join(root,'日麻自战.html'),html);
  fs.writeFileSync(path.join(root,'THIRD-PARTY-NOTICES.txt'),licenses+'\n');
  console.log('日麻自战.html · '+Math.round(Buffer.byteLength(html)/1024)+' KiB');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
