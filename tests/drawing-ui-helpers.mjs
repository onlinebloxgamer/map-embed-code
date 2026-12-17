import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';
export async function drawingBrowser({ live = false, width = 1440, height = 1000, touch = false } = {}) {
  const dist = resolve(process.env.DRAWING_BUILD || 'dist');
  const server = createServer((req,res) => {
    const path = new URL(req.url,'http://localhost').pathname;
    const file = resolve(dist,'.'+path+(path.endsWith('/')?'index.html':''));
    if (!file.startsWith(dist+sep)||!existsSync(file)) { res.writeHead(404).end();return; }
    res.setHeader('Content-Type',({'.svg':'image/svg+xml','.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.woff2':'font/woff2'})[extname(file)]||'application/octet-stream');res.end(readFileSync(file));
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
  await page.route(/googletagmanager|google-analytics/,r=>r.abort());
  if(!live) await page.route('https://tiles.openfreemap.org/**',r=>r.fulfill({json:{version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':'#e4e9e4'}}]}}));
  return {page,browser,url:`http://127.0.0.1:${server.address().port}/draw-on-a-map/`,close:async()=>{await browser.close();await new Promise(r=>server.close(r));}};
}
export async function tool(page,name,{dismiss = true} = {}) {
  const button=page.locator(`[data-tool=${name}]`);
  const group=button.locator('xpath=ancestor::details[contains(@class,"draw-tool-group")]');
  if(await group.count() && !await group.evaluate(el=>el.open)) await group.locator(':scope > summary').click();
  await button.click();
  if(dismiss && await page.locator('#draw-panel').isVisible()) await page.locator('#draw-panel-close').click();
}
export async function reveal(page,selector) {
  const target=page.locator(selector);
  const panel=target.locator('xpath=ancestor::aside');
  if(await panel.count() && !await panel.isVisible()) {
    const id=await panel.getAttribute('id');
    if(id==='draw-panel') { await page.locator('.draw-map-menu>summary').click();await page.locator('#draw-panel-toggle').click(); }
    else await page.locator(`[data-panel=${id}]`).last().click();
  }
  const parents=await target.locator('xpath=ancestor::details').all();
  for(const detail of parents) if(!await detail.evaluate(el=>el.open)) await detail.locator(':scope > summary').click();
  return target;
}
