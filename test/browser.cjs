'use strict';
// Integration test for our own standalone build, in a disposable offline
// headless browser context. No installed profile or remote site is used.
const {chromium}=require('playwright-core');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const {simulate}=require('../lib/engine');
const {unpack}=require('../lib/archive');
const dir=path.resolve(__dirname,'../artifacts/qa');
fs.mkdirSync(dir,{recursive:true});
const exe=[process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium','/usr/bin/google-chrome'].find(p=>p&&fs.existsSync(p));
const file=pathToFileURL(path.resolve(__dirname,'../日麻自战.html')).href;
async function test(){
  const browser=await chromium.launch({executablePath:exe,headless:true});
  try{
    const context=await browser.newContext({viewport:{width:1420,height:1000},acceptDownloads:true,offline:true});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',e=>{console.error('pageerror',String(e).slice(0,160));errors.push(e.message);});
    page.on('console',m=>{if (m.type()==='error')errors.push(m.text().slice(0,200));});
    page.on('request',req=>{if(/^https?:/.test(req.url())) errors.push('unexpected network request');});
    page.setDefaultTimeout(10000);
    const $=s=>page.locator(s);
    const click=id=>$('#'+id).click();
    const txt=id=>$('#'+id).innerText();
    async function shot(tag) {await page.screenshot({path:path.join(dir,tag+'.png'),fullPage:true});}
    async function download(id){
      const [r]=await Promise.all([page.waitForEvent('download'),click(id)]);
      const buf=fs.readFileSync(await r.path());
      return buf.toString('utf8');
    }
    await page.goto(file);
    await shot('home');
    assert.equal(errors.length,0,errors.join('\n'));
    assert.equal(await $('.seat').count(),4);
    assert.equal(await $('#stats tr').count(),4);
    for(const width of [1280,1024,960,810,600,390,340]){
      await page.setViewportSize({width,height:930});
      if ([1024,390].includes(width))await shot('screen-'+width);
      const over=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.card,.hand,.controls,.person,.numbers,.roundhead,.panelhead')].filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>[el.className||el.tagName,el.clientWidth,el.scrollWidth]));
      assert.deepEqual(over,[],'width '+width+' '+JSON.stringify(over));
    }
    await page.setViewportSize({width:1370,height:950});
    await click('inspect');
    await page.waitForFunction(()=>document.querySelector('#rechecked')?.textContent==='策略复算一致');
    assert.match(await txt('analysisBody'),/策略估值/);
    assert.match(await txt('analysisBody'),/危险度/);
    assert.equal(await $('.picked').count(),1);
    await shot('analysis');await click('close');
    await click('help');assert.match(await txt('content'),/MIT/);await click('close');
    const before=await txt('frame');
    await click('next');assert.notEqual(await txt('frame'),before);
    await click('prev');assert.equal(await txt('frame'),before);
    await $('#rate').selectOption('8');await click('play');
    await page.waitForFunction(s=>document.querySelector('#frame').textContent!==s,before);
    await click('play');await click('end');
    assert.match(await txt('result'),/流局/);
    await click('nextHand');assert.equal(await $('#rounds').inputValue(),'1');
    await click('prevHand');assert.equal(await $('#rounds').inputValue(),'0');
    const example=await download('save');
    assert.equal(unpack(JSON.parse(example)).options.mode,'east');
    await $('input[value="hand"]').check();
    await $('#games').fill('21');await $('#seed').fill('100');
    await $('#bot0').selectOption('call');await click('same');
    await $('#paired').check();await click('run');
    await page.waitForFunction(()=>document.querySelector('#status').textContent==='自战完成',undefined,{timeout:60000});
    assert.match(await txt('numbers'),/21 场 · 21 局/);
    await $('#matches').selectOption('17');
    await $('#stage').waitFor({state:'visible'});
    const record=await download('save');
    const r=unpack(JSON.parse(record));
    assert.equal(r.row.index,17);
    assert.deepEqual(r.row,simulate(r.options,17).row);
    assert.equal(JSON.stringify(r.paipu),JSON.stringify(simulate(r.options,17).paipu));
    const csv=await download('csv'),report=await download('summary'),batch=await download('batch');
    assert.equal(csv.trim().split(/\r?\n/).length,85);assert.equal(report.trim().split(/\r?\n/).length,5);
    await $('summary').first().click();await click('forward');assert.equal(await txt('page'),'2 / 2');
    await $('#rows button').first().click();assert.equal(await $('#matches').inputValue(),'12');
    await click('end');await shot('batch');
    await click('reset');await $('input[value="hanchan"]').check();await $('#games').fill('100');
    await click('run');await click('stop');assert.equal(await txt('status'),'已停止');
    assert(await $('#run').isVisible());
    const load=async s=>$('#file').setInputFiles({name:'test.json',mimeType:'application/json',buffer:Buffer.from(s)});
    const piece=JSON.parse(batch);
    piece.rows=piece.rows.filter(r=>[3,5,8,16].includes(r.index));
    await load(JSON.stringify(piece));
    await $('#resume').waitFor({state:'visible'});
    assert.match(await txt('numbers'),/4 场 · 4 局/);
    await $('#stage').waitFor({state:'visible'});
    await click('resume');
    await page.waitForFunction(()=>document.querySelector('#status').textContent==='自战完成',undefined,{timeout:60000});
    assert.equal(await download('batch'),batch,'resume must fill only the missing games');
    assert.equal(await download('csv'),csv);
    assert(await $('#resume').isHidden());
    await load(example);
    await page.waitForFunction(()=>document.querySelector('#source').textContent==='已导入');
    assert.equal(await download('save'),example);
    await load('{"bad":true}');
    await $('#notice').waitFor({state:'visible'});
    assert.match(await txt('notice'),/JSON/);
    await click('run');
    await page.waitForFunction(()=>document.querySelector('#status').textContent==='自战完成',undefined,{timeout:60000});
    assert.equal(await download('save'),example,'all four strategies and Node & browser results must agree');
    const batchPath=path.resolve(__dirname,'../测试结果/千场半庄.json');
    if (fs.existsSync(batchPath)) {
      await load(fs.readFileSync(batchPath,'utf8'));
      await page.waitForFunction(()=>document.querySelector('#matches').options.length===1000);
      await $('#stage').waitFor({state:'visible',timeout:30000});
      assert.deepEqual(JSON.parse(await download('save')),JSON.parse(fs.readFileSync(path.join(path.dirname(batchPath),'第一场完整牌谱.json'))));
      assert.equal(await download('summary'),fs.readFileSync(path.join(path.dirname(batchPath),'汇总.csv'),'utf8'));
      await $('#rounds').selectOption('6');await click('end');
      assert.equal(((await txt('result')).match(/放铳/g)||[]).length,2);
      await shot('sample-1000');
    }
    assert.deepEqual(errors,[]);
    console.log('Browser pass · offline / screens / playback / analysis / cancellation / 21 games / CSV / JSON / cache / resume / Node parity');
  }finally{await browser.close();}
}
test().catch(e=>{console.error(e.stack.slice(0,1100));process.exitCode=1;});
