'use strict';
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {render}=require('./report');
const dir=path.resolve(__dirname,'../artifacts/qa');
fs.mkdirSync(dir,{recursive:true});
const exe=[process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium','/usr/bin/google-chrome']
  .find(p=>p&&fs.existsSync(p));
function fixture() {
  const rows=Array.from({length:9},(_,i)=>({
    round:'东东东东南南南南南'[i]+'一二三四一二二三四'[i]+'局',honba:i===6?1:0,wind:'东南西北'[i%4],
    before:25000+i*1000,after:26000+i*1000,matches:1,result:'本家和牌',
    moves:[{action:'打',trigger:'摸四万',advice:'打东',actual:'打东',match:true,shanten:2,outs:[{name:'九万',n:4}]},
      {action:'吃',trigger:'他家打四筒',advice:'吃 四筒* 赤五筒 六筒',actual:'无法确认',match:null}]
  }));
  rows[0].moves[0].trigger='<img src=x onerror="void(0)">';
  const file=path.join(dir,'示例核对.html');
  fs.writeFileSync(file,render(rows));
  return file;
}
(async()=>{
  const file=process.argv[2]?path.resolve(process.argv[2]):fixture();
  const browser=await chromium.launch({executablePath:exe,headless:true});
  try {
    const context=await browser.newContext({offline:true,viewport:{width:1380,height:960}});
    const page=await context.newPage(),errors=[];
    page.setDefaultTimeout(4000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('unexpected request');});
    await page.goto(pathToFileURL(file).href);
    const count=await page.locator('nav button').count();
    assert(count>=1);
    assert.equal(await page.locator('img').count(),0);
    assert.equal(await page.locator('article:visible').count(),1);
    const tabs=page.locator('nav button');
    for(let i=0;i<count;i++){
      await tabs.nth(i).click();
      assert(await page.locator('#hand'+i).isVisible());
      await page.selectOption('#filter','key');
      assert.equal(await page.locator('tbody tr:not(.key):visible').count(),0);
      await page.selectOption('#filter','check');
      assert.equal(await page.locator('tr.ok:visible').count(),0);
      await page.selectOption('#filter','all');
    }
    await tabs.first().click();
    if(await page.locator('summary:visible').count()) {
      await page.locator('summary:visible').first().click();
      assert.equal(await page.locator('details[open]').count(),1);
      await page.locator('summary:visible').first().click();
    }
    for(const width of [1380,390]){
      await page.setViewportSize({width,height:960});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
      await page.screenshot({path:path.join(dir,'review-'+width+'.png')});
    }
    assert.deepEqual(errors,[]);
    console.log('离线 HTML 核对通过 · '+count+' 个局签 · 筛选、有效牌展开、桌面与手机布局');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
